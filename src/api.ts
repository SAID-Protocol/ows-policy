/**
 * SAID Protocol API Client
 * Calls live SAID API endpoints for agent verification and reputation
 */

export interface TrustScore {
  score: number;          // 0-100 composite score
  tier: string;           // "unranked" | "bronze" | "silver" | "gold"
  badges: string[];       // ["verified", "trusted", "active", ...]
  sources: string[];      // ["said", "fairscale"]
  identity: number;       // 0-10
  activity: number;       // 0-10
  economic: number;       // 0-10
  ecosystem: number;      // 0-10
  longevity: number;      // 0-10
  fairscale: number;      // 0-10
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
 * Spending limits based on SAID trust tier.
 *
 * Research-backed defaults (Coinbase AgentKit, x402, Chimoney):
 * - Anonymous (no SAID identity):        $0.50/tx,   $5/day
 * - Registered (not verified):           $5/tx,      $25/day
 * - Verified (score <50):                $50/tx,     $250/day
 * - Trusted  (score 50-79):              $250/tx,    $1,000/day
 * - Elite    (score 80+):                $1,000/tx,  $5,000/day
 *
 * Coinbase AgentKit defaults to $50/tx, $500/session, $1,000/day.
 * Our Verified tier matches their per-tx default exactly.
 */
export interface SpendingLimits {
  perTransaction: number;
  dailyCap: number;
}

export function calculateSpendingLimit(agent: SAIDAgent | null): number {
  return getSpendingLimits(agent).perTransaction;
}

export function getSpendingLimits(agent: SAIDAgent | null): SpendingLimits {
  if (!agent || !agent.registered) {
    return { perTransaction: 0.50, dailyCap: 5 };
  }

  if (!agent.verified) {
    return { perTransaction: 5, dailyCap: 25 };
  }

  // Use trustScore if available
  if (agent.trustScore) {
    const score = agent.trustScore.score;
    if (score >= 80) return { perTransaction: 1000, dailyCap: 5000 };
    if (score >= 50) return { perTransaction: 250, dailyCap: 1000 };
    return { perTransaction: 50, dailyCap: 250 };
  }

  // Fallback to legacy reputation
  const fc = agent.reputation.feedbackCount;
  const s = agent.reputation.score;
  if (fc >= 50 && s >= 0.95) return { perTransaction: 1000, dailyCap: 5000 };
  if (fc >= 10 && s >= 0.80) return { perTransaction: 250, dailyCap: 1000 };
  return { perTransaction: 50, dailyCap: 250 };
}

/**
 * Get human-readable tier name
 */
export function getTierName(agent: SAIDAgent | null): string {
  if (!agent || !agent.registered) return "Anonymous";
  if (!agent.verified) return "Registered";

  if (agent.trustScore) {
    const score = agent.trustScore.score;
    if (score >= 80) return "Elite";
    if (score >= 50) return "Trusted";
    return "Verified";
  }

  // Fallback to legacy reputation
  const fc = agent.reputation.feedbackCount;
  const s = agent.reputation.score;
  if (fc >= 50 && s >= 0.95) return "Elite";
  if (fc >= 10 && s >= 0.80) return "Trusted";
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
