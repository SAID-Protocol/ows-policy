import { verifySAIDAgent, calculateSpendingLimit, getSpendingLimits, getTierName, getTrustRatio, SAIDAgent } from "./api";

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
  
  /** Fixed spending limit in USD (if not using dynamic limits) */
  fixedLimitUSD?: number;
  
  /** Block anonymous agents entirely */
  blockAnonymous?: boolean;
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
    spendingLimit?: number;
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
 */
export class SAIDPolicy {
  private config: SAIDPolicyConfig;

  constructor(config: SAIDPolicyConfig = {}) {
    this.config = {
      requireVerified: config.requireVerified || false,
      minTrustScore: config.minTrustScore || 0,
      useDynamicLimits: config.useDynamicLimits !== undefined ? config.useDynamicLimits : true,
      fixedLimitUSD: config.fixedLimitUSD,
      blockAnonymous: config.blockAnonymous || false,
    };
  }

  /**
   * Evaluate whether a transaction should be allowed
   */
  async evaluate(request: TransactionRequest): Promise<PolicyResult> {
    try {
      // Step 1: Verify agent via SAID API
      const agent = await verifySAIDAgent(request.signerAddress);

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
        
        // Allow anonymous with $0.50/tx limit
        const anonLimits = getSpendingLimits(null);
        const anonLimit = this.config.useDynamicLimits ? anonLimits.perTransaction : (this.config.fixedLimitUSD || 100);
        
        if (request.amountUSD && request.amountUSD > anonLimit) {
          return {
            allowed: false,
            reason: `Transaction $${request.amountUSD} exceeds $${anonLimit} limit for anonymous agents. Register at saidprotocol.com`,
            metadata: { agentTier: "Anonymous", spendingLimit: anonLimit },
          };
        }
        
        return {
          allowed: true,
          metadata: {
            agentTier: "Anonymous",
            spendingLimit: anonLimit,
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
              isVerified: agent.verified,
              agent,
            },
          };
        }
      }

      // Step 4: Check spending limit
      if (request.amountUSD) {
        const limit = this.config.useDynamicLimits
          ? calculateSpendingLimit(agent)
          : this.config.fixedLimitUSD || 100;
        
        if (request.amountUSD > limit) {
          return {
            allowed: false,
            reason: `Transaction amount $${request.amountUSD} exceeds spending limit $${limit} for ${getTierName(agent)} tier`,
            metadata: {
              agentTier: getTierName(agent),
              spendingLimit: limit,
              isVerified: agent.verified,
              agent,
            },
          };
        }
      }

      // All checks passed
      return {
        allowed: true,
        metadata: {
          agentTier: getTierName(agent),
          spendingLimit: this.config.useDynamicLimits 
            ? calculateSpendingLimit(agent)
            : this.config.fixedLimitUSD || 100,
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
