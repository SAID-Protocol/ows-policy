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
 * Calculate spending limit based on SAID trust score
 * 
 * Tier system (from SAID spec):
 * - Anonymous: $1 limit
 * - Unverified (0-19): $10 limit
 * - Bronze (20-39): $50 limit
 * - Silver (40-59): $100 limit
 * - Gold (60-79): $500 limit
 * - Platinum (80-100): $1000 limit
 */
export function calculateSpendingLimit(agent: SAIDAgent | null): number {
  if (!agent || !agent.registered) {
    return 1; // $1 for anonymous
  }
  
  if (!agent.verified) {
    return 10; // $10 for unverified
  }
  
  // Use trustScore if available
  if (agent.trustScore) {
    const ts = agent.trustScore;
    
    if (ts.score >= 80) return 1000;  // Platinum
    if (ts.score >= 60) return 500;   // Gold
    if (ts.score >= 40) return 100;   // Silver
    if (ts.score >= 20) return 50;    // Bronze
    return 10;                        // Unverified tier
  }
  
  // Fallback to legacy reputation
  if (agent.reputation.feedbackCount === 0) return 50;
  if (agent.reputation.feedbackCount < 10) return 100;
  if (agent.reputation.feedbackCount >= 50 && agent.reputation.score >= 0.95) return 1000;
  if (agent.reputation.score >= 0.80) return 500;
  return 100;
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
