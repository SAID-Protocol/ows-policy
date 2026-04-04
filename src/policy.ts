import { verifySAIDAgent, calculateSpendingLimits, getTierName, getTrustRatio, SAIDAgent, SpendingLimits } from "./api";

/**
 * Policy configuration for SAID-gated signing
 */
export interface SAIDPolicyConfig {
  /** Require verified SAID identity */
  requireVerified?: boolean;
  
  /** Minimum trust score (0-100 scale) */
  minTrustScore?: number;
  
  /** Use dynamic spending limits based on SAID tier */
  useDynamicLimits?: boolean;
  
  /** Fixed per-tx limit in USD (if not using dynamic limits) */
  fixedPerTxLimit?: number;
  
  /** Fixed daily cap in USD (if not using dynamic limits) */
  fixedDailyCap?: number;
  
  /** Block anonymous agents entirely */
  blockAnonymous?: boolean;
  
  /** Daily spend tracker (wallet -> USD spent today) */
  dailySpendTracker?: Map<string, number>;
}

/**
 * Transaction request (matches OWS policy format)
 */
export interface TransactionRequest {
  signerAddress: string;
  amountUSD?: number;
  chainId?: string;
  to?: string;
  data?: string;
}

/**
 * Policy evaluation result
 */
export interface PolicyResult {
  allowed: boolean;
  reason?: string;
  metadata?: {
    agentTier?: string;
    perTxLimit?: number;
    dailyCap?: number;
    dailyRemaining?: number;
    trustScore?: number;
    isVerified?: boolean;
    agent?: SAIDAgent;
  };
}

/**
 * SAID Protocol Policy for OWS
 * 
 * Integrates SAID's identity and trust system
 * with OWS's policy engine for identity-gated signing
 * 
 * Industry-aligned limits (Coinbase AgentKit, x402, Chimoney):
 * - Per-transaction limits prevent single catastrophic transfers
 * - Daily caps are the real safety net (prevent drain via many small txs)
 */
export class SAIDPolicy {
  private config: SAIDPolicyConfig;

  constructor(config: SAIDPolicyConfig = {}) {
    this.config = {
      requireVerified: config.requireVerified || false,
      minTrustScore: config.minTrustScore || 0,
      useDynamicLimits: config.useDynamicLimits !== undefined ? config.useDynamicLimits : true,
      fixedPerTxLimit: config.fixedPerTxLimit,
      fixedDailyCap: config.fixedDailyCap,
      blockAnonymous: config.blockAnonymous || false,
      dailySpendTracker: config.dailySpendTracker || new Map<string, number>(),
    };
  }

  /**
   * Get current daily spend for a wallet
   */
  getDailySpend(wallet: string): number {
    return this.config.dailySpendTracker?.get(wallet) || 0;
  }

  /**
   * Record spend for a wallet (call after transaction completes)
   */
  recordSpend(wallet: string, amount: number): void {
    const current = this.getDailySpend(wallet);
    this.config.dailySpendTracker?.set(wallet, current + amount);
  }

  /**
   * Reset daily spend tracker (call at start of new day)
   */
  resetDailySpend(): void {
    this.config.dailySpendTracker?.clear();
  }

  /**
   * Evaluate whether a transaction should be allowed
   */
  async evaluate(request: TransactionRequest): Promise<PolicyResult> {
    try {
      // Step 1: Verify agent via SAID API
      const agent = await verifySAIDAgent(request.signerAddress);

      // Get spending limits
      const limits: SpendingLimits = this.config.useDynamicLimits
        ? calculateSpendingLimits(agent)
        : { perTx: this.config.fixedPerTxLimit || 100, daily: this.config.fixedDailyCap || 1000, tier: "Custom" };

      // Handle no SAID identity
      if (!agent) {
        if (this.config.blockAnonymous) {
          return {
            allowed: false,
            reason: `No SAID identity found for wallet ${request.signerAddress}`,
          };
        }
        
        if (this.config.requireVerified) {
          return {
            allowed: false,
            reason: `No SAID identity found. Register at saidprotocol.com`,
          };
        }
        
        // Check limits for anonymous
        if (request.amountUSD) {
          // Per-transaction check
          if (request.amountUSD > limits.perTx) {
            return {
              allowed: false,
              reason: `Transaction amount $${request.amountUSD} exceeds per-tx limit for anonymous agents ($${limits.perTx})`,
              metadata: { 
                agentTier: "Anonymous", 
                perTxLimit: limits.perTx,
                dailyCap: limits.daily,
                dailyRemaining: limits.daily - this.getDailySpend(request.signerAddress),
              },
            };
          }
          
          // Daily cap check
          const dailySpend = this.getDailySpend(request.signerAddress);
          const remaining = limits.daily - dailySpend;
          if (request.amountUSD > remaining) {
            return {
              allowed: false,
              reason: `Transaction would exceed daily cap for anonymous agents ($${limits.daily}/day, $${remaining.toFixed(2)} remaining)`,
              metadata: { 
                agentTier: "Anonymous", 
                perTxLimit: limits.perTx,
                dailyCap: limits.daily,
                dailyRemaining: remaining,
              },
            };
          }
        }
        
        return {
          allowed: true,
          metadata: {
            agentTier: "Anonymous",
            perTxLimit: limits.perTx,
            dailyCap: limits.daily,
            dailyRemaining: limits.daily - this.getDailySpend(request.signerAddress),
            isVerified: false,
          },
        };
      }

      // Step 2: Check verification requirement
      if (this.config.requireVerified && !agent.verified) {
        return {
          allowed: false,
          reason: `Agent is not SAID verified. Verification costs 0.01 SOL.`,
          metadata: {
            agentTier: getTierName(agent),
            perTxLimit: limits.perTx,
            dailyCap: limits.daily,
            isVerified: false,
            agent,
          },
        };
      }

      // Step 3: Check trust score threshold
      if (this.config.minTrustScore && agent.trustScore) {
        const trustScore = agent.trustScore.score;
        
        if (trustScore < this.config.minTrustScore) {
          return {
            allowed: false,
            reason: `Agent trust score ${trustScore} is below minimum ${this.config.minTrustScore}`,
            metadata: {
              agentTier: getTierName(agent),
              trustScore,
              perTxLimit: limits.perTx,
              dailyCap: limits.daily,
              isVerified: agent.verified,
              agent,
            },
          };
        }
      }

      // Step 4: Check spending limits (per-tx and daily)
      if (request.amountUSD) {
        // Per-transaction check
        if (request.amountUSD > limits.perTx) {
          return {
            allowed: false,
            reason: `Transaction amount $${request.amountUSD} exceeds per-tx limit $${limits.perTx} for ${limits.tier} tier`,
            metadata: {
              agentTier: limits.tier,
              perTxLimit: limits.perTx,
              dailyCap: limits.daily,
              dailyRemaining: limits.daily - this.getDailySpend(request.signerAddress),
              isVerified: agent.verified,
              agent,
            },
          };
        }
        
        // Daily cap check
        const dailySpend = this.getDailySpend(request.signerAddress);
        const remaining = limits.daily - dailySpend;
        if (request.amountUSD > remaining) {
          return {
            allowed: false,
            reason: `Transaction would exceed daily cap for ${limits.tier} tier ($${limits.daily}/day, $${remaining.toFixed(2)} remaining)`,
            metadata: {
              agentTier: limits.tier,
              perTxLimit: limits.perTx,
              dailyCap: limits.daily,
              dailyRemaining: remaining,
              isVerified: agent.verified,
              agent,
            },
          };
        }
      }

      // All checks passed
      const dailySpend = this.getDailySpend(request.signerAddress);
      return {
        allowed: true,
        metadata: {
          agentTier: limits.tier,
          perTxLimit: limits.perTx,
          dailyCap: limits.daily,
          dailyRemaining: limits.daily - dailySpend,
          trustScore: agent.trustScore?.score,
          isVerified: agent.verified,
          agent,
        },
      };
    } catch (error) {
      console.error("Policy evaluation error:", error);
      return {
        allowed: false,
        reason: `Policy evaluation failed: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  }

  getConfig(): SAIDPolicyConfig {
    return { ...this.config };
  }

  updateConfig(updates: Partial<SAIDPolicyConfig>): void {
    this.config = { ...this.config, ...updates };
  }
}
