/**
 * SAID Protocol API Client
 * Calls live SAID API endpoints for agent verification and reputation
 */

export interface TrustScore {
  score: number;          // 0-100 composite score
  tier: string;           // "unverified" | "bronze" | "silver" | "gold" | "platinum"
  badges: string[];       // ["verified", "trusted", "active", ...]
  sources: string[];      // ["said", "fairscale"]
  identity: number;       // 0-25 pts (SAID layer)
  activity: number;       // 0-18 pts (SAID layer)
  economic: number;       // 0-14 pts (SAID layer) + 0-12 pts (FairScale layer)
  ecosystem: number;      // 0-8 pts (SAID layer)
  longevity: number;      // 0-5 pts (SAID layer)
  fairscale: number;      // 0-30 pts (FairScale layer total)
  computedAt: string;     // ISO timestamp
}

export interface SAIDAgent {
  registered: boolean;
  verified: boolean;
  wallet: string;
  pda?: string;
  identity: {
    name?: string;
    description?: string;
    twitter?: string;
    website?: string;
    image?: string | null;
  };
  reputation: {
    score: number;
    feedbackCount: number;
    trustTier: string;
  };
  trustScore?: TrustScore;
  endpoints?: {
    mcp?: string | null;
    a2a?: string | null;
  };
  serviceTypes?: string[];
  skills?: string[];
  registeredAt?: string;
}

/**
 * Verify an agent via SAID Protocol API
 */
export async function verifySAIDAgent(wallet: string): Promise<SAIDAgent | null> {
  try {
    const response = await fetch(`https://api.saidprotocol.com/api/verify/${wallet}`);
    
    if (!response.ok) {
      if (response.status === 404) {
        return null;
      }
      throw new Error(`API error: ${response.status}`);
    }
    
    const data = await response.json();
    
    // Normalize reputation score for basis points (legacy compatibility)
    if (data.reputation?.score > 1) {
      data.reputation.score /= 10000;
    }

    return data;
  } catch (error) {
    console.error(`Failed to verify SAID agent ${wallet}:`, error);
    return null;
  }
}

/**
 * Spending limits for an agent tier
 */
export interface SpendingLimits {
  perTx: number;    // Per-transaction limit in USD
  daily: number;    // Daily cap in USD
  tier: string;     // Tier name
}

/**
 * Calculate spending limits based on SAID trust score
 * 
 * Aligned with industry benchmarks:
 * - Coinbase AgentKit: $50/tx, $500/session, $1,000/day
 * - x402 defaults: $1/req, $100/day
 * - Chimoney L2: $50/tx, $200/day
 * 
 * Tier system:
 * - Anonymous: $0.50/tx, $5/day (x402 micropayments only)
 * - Registered (0-19): $5/tx, $25/day (small swaps, API payments)
 * - Verified (20-49): $50/tx, $250/day (matches Coinbase default)
 * - Trusted (50-79): $250/tx, $1,000/day (matches Coinbase daily cap)
 * - Elite (80+): $1,000/tx, $5,000/day (treasury ops, earned)
 */
export function calculateSpendingLimits(agent: SAIDAgent | null): SpendingLimits {
  // Anonymous: x402 micropayments only
  if (!agent || !agent.registered) {
    return { perTx: 0.50, daily: 5, tier: "Anonymous" };
  }
  
  // Registered but unverified: small transactions
  if (!agent.verified) {
    return { perTx: 5, daily: 25, tier: "Registered" };
  }
  
  // Use trustScore if available
  if (agent.trustScore) {
    const ts = agent.trustScore;
    
    if (ts.score >= 80) {
      return { perTx: 1000, daily: 5000, tier: "Elite" };
    }
    if (ts.score >= 50) {
      return { perTx: 250, daily: 1000, tier: "Trusted" };
    }
    if (ts.score >= 20) {
      return { perTx: 50, daily: 250, tier: "Verified" };
    }
    return { perTx: 50, daily: 250, tier: "Verified" };
  }
  
  // Fallback to legacy reputation
  if (agent.reputation.feedbackCount >= 50 && agent.reputation.score >= 0.95) {
    return { perTx: 1000, daily: 5000, tier: "Elite" };
  }
  if (agent.reputation.score >= 0.80) {
    return { perTx: 250, daily: 1000, tier: "Trusted" };
  }
  return { perTx: 50, daily: 250, tier: "Verified" };
}

/**
 * @deprecated Use calculateSpendingLimits() instead
 */
export function calculateSpendingLimit(agent: SAIDAgent | null): number {
  return calculateSpendingLimits(agent).perTx;
}

/**
 * Get human-readable tier name
 */
export function getTierName(agent: SAIDAgent | null): string {
  if (!agent || !agent.registered) return "Anonymous";
  if (!agent.verified) return "Unverified";
  
  if (agent.trustScore) {
    const tier = agent.trustScore.tier;
    const badges = agent.trustScore.badges || [];
    
    // Use tier from API directly
    if (tier === "platinum") return "Platinum";
    if (tier === "gold") return badges.includes("trusted") ? "Gold (Trusted)" : "Gold";
    if (tier === "silver") return "Silver";
    if (tier === "bronze") return "Bronze";
    return "Verified";
  }
  
  return "Verified";
}

/**
 * Get trust score as 0-1 ratio
 */
export function getTrustRatio(agent: SAIDAgent): number {
  if (agent.trustScore) {
    return agent.trustScore.score / 100;
  }
  return agent.reputation.score;
}
