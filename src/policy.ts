import {
  SAIDApiClient,
  verifySAIDAgent,
  calculateSpendingLimit,
  getSpendingLimits,
  getTierName,
  getTrustRatio,
  type SAIDAgent,
  type TrustScore,
  type SpendingLimits,
} from "./api";

// ── Policy Types ────────────────────────────────────────────────────────────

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
  /** Block slashed agents entirely (DEFAULT: true) */
  blockSlashed?: boolean;
  /** Require minimum SOL staked as economic collateral */
  minStakeSOL?: number;
  /** Max daily spend in USD (overrides tier default) */
  maxDailyUSD?: number;
  /** Allowlist of wallet addresses that bypass all checks */
  allowlist?: string[];
  /** Blocklist of wallet addresses always denied */
  blocklist?: string[];
}

export interface TransactionRequest {
  signerAddress: string;
  amountUSD?: number;
  chainId?: string;
  to?: string;
  data?: string;
}

export interface PolicyResult {
  allowed: boolean;
  reason?: string;
  metadata?: {
    agentTier?: string;
    spendingLimit?: number;
    dailyCap?: number;
    trustScore?: number;
    isVerified?: boolean;
    slashed?: boolean;
    stakedSOL?: number;
    agent?: SAIDAgent;
  };
}

// ── Presets ─────────────────────────────────────────────────────────────────

export type PresetName = "strict" | "balanced" | "permissive" | "x402";

export function getPreset(name: PresetName): SAIDPolicyConfig {
  switch (name) {
    case "strict":
      return {
        requireVerified: true,
        minTrustScore: 50,
        useDynamicLimits: true,
        blockAnonymous: true,
        blockSlashed: true,
        minStakeSOL: 1,
      };
    case "balanced":
      return {
        requireVerified: false,
        minTrustScore: 0,
        useDynamicLimits: true,
        blockAnonymous: false,
        blockSlashed: true,
        minStakeSOL: 0,
      };
    case "permissive":
      return {
        requireVerified: false,
        minTrustScore: 0,
        useDynamicLimits: false,
        fixedLimitUSD: 500,
        blockAnonymous: false,
        blockSlashed: true,
      };
    case "x402":
      return {
        requireVerified: false,
        minTrustScore: 0,
        useDynamicLimits: true,
        blockAnonymous: false,
        blockSlashed: true,
        maxDailyUSD: 1000,
      };
  }
}

// ── Policy Engine ───────────────────────────────────────────────────────────

/**
 * SAID Protocol Policy for OWS — Identity-gated signing with enforcement.
 *
 * Evaluates transactions against SAID's trust and enforcement data.
 * Slashed agents are frozen. Staked agents get higher limits.
 * Anonymous agents get micro-transaction access only.
 */
export class SAIDPolicy {
  private config: Required<SAIDPolicyConfig>;
  private client: SAIDApiClient;

  constructor(config: SAIDPolicyConfig = {}, client?: SAIDApiClient) {
    this.config = {
      requireVerified: config.requireVerified ?? false,
      minTrustScore: config.minTrustScore ?? 0,
      useDynamicLimits: config.useDynamicLimits ?? true,
      fixedLimitUSD: config.fixedLimitUSD ?? 100,
      blockAnonymous: config.blockAnonymous ?? false,
      blockSlashed: config.blockSlashed ?? true,
      minStakeSOL: config.minStakeSOL ?? 0,
      maxDailyUSD: config.maxDailyUSD ?? Infinity,
      allowlist: config.allowlist ?? [],
      blocklist: config.blocklist ?? [],
    };
    this.client = client ?? new SAIDApiClient();
  }

  /**
   * Evaluate whether a transaction should be allowed.
   *
   * Pipeline (short-circuits on first failure):
   * 1. Allowlist bypass
   * 2. Blocklist check
   * 3. Fetch SAID identity
   * 4. Slashed check (enforcement)
   * 5. Anonymous check
   * 6. Verification requirement
   * 7. Trust score threshold
   * 8. Minimum stake requirement
   * 9. Spending limit check
   */
  async evaluate(request: TransactionRequest): Promise<PolicyResult> {
    const addr = request.signerAddress;

    // 1. Allowlist bypass
    if (this.config.allowlist.includes(addr)) {
      return {
        allowed: true,
        metadata: { agentTier: "Allowlisted" },
      };
    }

    // 2. Blocklist check
    if (this.config.blocklist.includes(addr)) {
      return {
        allowed: false,
        reason: `Wallet ${addr} is blocklisted`,
      };
    }

    try {
      // 3. Fetch SAID identity
      const agent = await this.client.verifyAgent(addr);

      // Handle no SAID identity
      if (!agent) {
        if (this.config.blockAnonymous) {
          return {
            allowed: false,
            reason: `No SAID identity found for wallet ${addr}`,
          };
        }
        if (this.config.requireVerified) {
          return {
            allowed: false,
            reason: `No SAID identity found. Register at saidprotocol.com`,
          };
        }

        // Anonymous with micro limits
        const anonLimits = getSpendingLimits(null);
        const anonLimit = this.config.useDynamicLimits
          ? anonLimits.perTransaction
          : this.config.fixedLimitUSD;

        if (request.amountUSD && request.amountUSD > anonLimit) {
          return {
            allowed: false,
            reason: `Transaction $${request.amountUSD} exceeds $${anonLimit} limit for anonymous agents. Register at saidprotocol.com`,
            metadata: {
              agentTier: "Anonymous",
              spendingLimit: anonLimit,
              dailyCap: anonLimits.dailyCap,
            },
          };
        }

        return {
          allowed: true,
          metadata: {
            agentTier: "Anonymous",
            spendingLimit: anonLimit,
            dailyCap: Math.min(anonLimits.dailyCap, this.config.maxDailyUSD),
            isVerified: false,
          },
        };
      }

      // 4. Slashed check (ENFORCEMENT — SAID's unique differentiator)
      if (agent.slashed && this.config.blockSlashed) {
        return {
          allowed: false,
          reason: `Agent ${addr} has been SLASHED by SAID Protocol. Economic enforcement applied. Transactions blocked.`,
          metadata: {
            agentTier: "Slashed",
            slashed: true,
            isVerified: agent.verified,
            agent,
          },
        };
      }

      // 5. Anonymous check (registered but somehow anonymous)
      if (!agent.registered && this.config.blockAnonymous) {
        return {
          allowed: false,
          reason: `Agent not registered on SAID Protocol`,
        };
      }

      // 6. Verification requirement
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

      // 7. Trust score threshold
      if (this.config.minTrustScore > 0 && agent.trustScore) {
        const score = agent.trustScore.score;
        if (score < this.config.minTrustScore) {
          return {
            allowed: false,
            reason: `Agent trust score ${score} is below minimum ${this.config.minTrustScore}`,
            metadata: {
              agentTier: getTierName(agent),
              trustScore: score,
              isVerified: agent.verified,
              agent,
            },
          };
        }
      }

      // 8. Minimum stake requirement
      const staked = agent.stakedSOL ?? 0;
      if (this.config.minStakeSOL > 0 && staked < this.config.minStakeSOL) {
        return {
          allowed: false,
          reason: `Agent stake ${staked} SOL is below minimum ${this.config.minStakeSOL} SOL`,
          metadata: {
            agentTier: getTierName(agent),
            stakedSOL: staked,
            isVerified: agent.verified,
            agent,
          },
        };
      }

      // 9. Spending limit check
      const limits = getSpendingLimits(agent);
      const perTxLimit = this.config.useDynamicLimits
        ? limits.perTransaction
        : this.config.fixedLimitUSD;
      const dailyCap = Math.min(limits.dailyCap, this.config.maxDailyUSD);

      if (request.amountUSD && request.amountUSD > perTxLimit) {
        return {
          allowed: false,
          reason: `Transaction amount $${request.amountUSD} exceeds spending limit $${perTxLimit} for ${getTierName(agent)} tier`,
          metadata: {
            agentTier: getTierName(agent),
            spendingLimit: perTxLimit,
            dailyCap,
            trustScore: agent.trustScore?.score,
            isVerified: agent.verified,
            slashed: agent.slashed,
            stakedSOL: staked,
            agent,
          },
        };
      }

      // All checks passed
      return {
        allowed: true,
        metadata: {
          agentTier: getTierName(agent),
          spendingLimit: perTxLimit,
          dailyCap,
          trustScore: agent.trustScore?.score,
          isVerified: agent.verified,
          slashed: agent.slashed,
          stakedSOL: staked,
          agent,
        },
      };
    } catch (error) {
      return {
        allowed: false,
        reason: `Policy evaluation failed: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  }

  /**
   * Batch evaluate multiple wallets against this policy.
   * Uses Promise.all for concurrent API calls.
   */
  async evaluateBatch(
    requests: TransactionRequest[],
  ): Promise<PolicyResult[]> {
    return Promise.all(requests.map((r) => this.evaluate(r)));
  }

  /**
   * Check if a wallet passes the policy without a transaction amount.
   * Useful for pre-flight trust checks.
   */
  async check(wallet: string): Promise<PolicyResult> {
    return this.evaluate({ signerAddress: wallet });
  }

  /**
   * Filter a list of wallets, returning only those that pass the policy.
   */
  async filterTrusted(
    wallets: string[],
    minAmountUSD?: number,
  ): Promise<string[]> {
    const results = await this.evaluateBatch(
      wallets.map((w) => ({ signerAddress: w, amountUSD: minAmountUSD })),
    );
    return wallets.filter((_, i) => results[i].allowed);
  }

  getConfig(): SAIDPolicyConfig {
    return { ...this.config, allowlist: [...this.config.allowlist], blocklist: [...this.config.blocklist] };
  }

  updateConfig(updates: Partial<SAIDPolicyConfig>): void {
    this.config = { ...this.config, ...updates } as Required<SAIDPolicyConfig>;
  }

  invalidateCache(wallet?: string): void {
    if (wallet) {
      this.client.invalidate(wallet);
    } else {
      this.client.clearCache();
    }
  }
}

// ── Convenience: create policy from preset ──────────────────────────────────

export function createPolicy(
  presetOrConfig: PresetName | SAIDPolicyConfig,
  overrides?: Partial<SAIDPolicyConfig>,
): SAIDPolicy {
  const base =
    typeof presetOrConfig === "string"
      ? getPreset(presetOrConfig)
      : presetOrConfig;
  return new SAIDPolicy({ ...base, ...overrides });
}

// ── Re-exports ──────────────────────────────────────────────────────────────

export {
  SAIDApiClient,
  verifySAIDAgent,
  calculateSpendingLimit,
  getSpendingLimits,
  getTierName,
  getTrustRatio,
};
export type { SAIDAgent, TrustScore, SpendingLimits };
export type { SAIDApiClientOptions } from "./api";
