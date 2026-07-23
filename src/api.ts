/**
 * SAID Protocol API Client
 * Calls live SAID API endpoints for agent verification, reputation, and enforcement
 */

// ── Types ──────────────────────────────────────────────────────────────────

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
  /** True if agent has been slashed (economic enforcement applied) */
  slashed?: boolean;
  /** SOL staked as economic collateral */
  stakedSOL?: number;
}

export interface SpendingLimits {
  perTransaction: number;
  dailyCap: number;
}

// ── Cache ──────────────────────────────────────────────────────────────────

interface CacheEntry<T> {
  value: T;
  expires: number;
}

const DEFAULT_TTL_MS = 5 * 60 * 1000; // 5 minutes

class TTLCache {
  private store = new Map<string, CacheEntry<unknown>>();
  private ttlMs: number;

  constructor(ttlMs: number = DEFAULT_TTL_MS) {
    this.ttlMs = ttlMs;
  }

  get<T>(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expires) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value as T;
  }

  set<T>(key: string, value: T): void {
    this.store.set(key, { value, expires: Date.now() + this.ttlMs });
  }

  invalidate(key: string): void {
    this.store.delete(key);
  }

  clear(): void {
    this.store.clear();
  }
}

// ── Retry helper ────────────────────────────────────────────────────────────

async function fetchWithRetry(
  url: string,
  retries = 2,
  baseDelayMs = 500,
): Promise<Response> {
  let lastError: Error | null = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url);
      // Retry on 429 and 5xx
      if (res.status === 429 || res.status >= 500) {
        if (attempt < retries) {
          const delay = baseDelayMs * Math.pow(2, attempt);
          await new Promise((r) => setTimeout(r, delay));
          continue;
        }
      }
      return res;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (attempt < retries) {
        const delay = baseDelayMs * Math.pow(2, attempt);
        await new Promise((r) => setTimeout(r, delay));
        continue;
      }
    }
  }
  throw lastError ?? new Error("Request failed after retries");
}

// ── Client Factory ──────────────────────────────────────────────────────────

export interface SAIDApiClientOptions {
  baseUrl?: string;
  cacheTtlMs?: number;
  retries?: number;
}

export class SAIDApiClient {
  private baseUrl: string;
  private cache: TTLCache;
  private retries: number;

  constructor(opts: SAIDApiClientOptions = {}) {
    this.baseUrl = opts.baseUrl ?? "https://api.saidprotocol.com";
    this.cache = new TTLCache(opts.cacheTtlMs ?? DEFAULT_TTL_MS);
    this.retries = opts.retries ?? 2;
  }

  async verifyAgent(wallet: string): Promise<SAIDAgent | null> {
    const cacheKey = `verify:${wallet}`;
    const cached = this.cache.get<SAIDAgent | null>(cacheKey);
    if (cached !== undefined) return cached;

    try {
      const res = await fetchWithRetry(
        `${this.baseUrl}/api/verify/${wallet}`,
        this.retries,
      );
      if (!res.ok) {
        if (res.status === 404) {
          this.cache.set(cacheKey, null);
          return null;
        }
        throw new Error(`API error: ${res.status}`);
      }
      const data = (await res.json()) as SAIDAgent;

      // Normalize reputation score for basis points (legacy compatibility)
      if (data.reputation?.score > 1) {
        data.reputation.score /= 10000;
      }

      this.cache.set(cacheKey, data);
      return data;
    } catch {
      return null;
    }
  }

  async getTrustScore(wallet: string): Promise<TrustScore | null> {
    const cacheKey = `score:${wallet}`;
    const cached = this.cache.get<TrustScore | null>(cacheKey);
    if (cached !== undefined) return cached;

    try {
      const res = await fetchWithRetry(
        `${this.baseUrl}/v1/score/${wallet}`,
        this.retries,
      );
      if (!res.ok) {
        if (res.status === 404) {
          this.cache.set(cacheKey, null);
          return null;
        }
        throw new Error(`API error: ${res.status}`);
      }
      const data = (await res.json()) as TrustScore;
      this.cache.set(cacheKey, data);
      return data;
    } catch {
      return null;
    }
  }

  invalidate(wallet: string): void {
    this.cache.invalidate(`verify:${wallet}`);
    this.cache.invalidate(`score:${wallet}`);
  }

  clearCache(): void {
    this.cache.clear();
  }
}

// ── Standalone functions (backwards-compatible) ─────────────────────────────

const defaultClient = new SAIDApiClient();

export async function verifySAIDAgent(wallet: string): Promise<SAIDAgent | null> {
  return defaultClient.verifyAgent(wallet);
}

// ── Tier logic ──────────────────────────────────────────────────────────────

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
 * Slashed agents:                        $0/tx,      $0/day (FROZEN)
 */
export function calculateSpendingLimit(agent: SAIDAgent | null): number {
  return getSpendingLimits(agent).perTransaction;
}

export function getSpendingLimits(agent: SAIDAgent | null): SpendingLimits {
  // Slashed agents get nothing
  if (agent?.slashed) {
    return { perTransaction: 0, dailyCap: 0 };
  }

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

export function getTierName(agent: SAIDAgent | null): string {
  if (agent?.slashed) return "Slashed";
  if (!agent || !agent.registered) return "Anonymous";
  if (!agent.verified) return "Registered";

  if (agent.trustScore) {
    const score = agent.trustScore.score;
    if (score >= 80) return "Elite";
    if (score >= 50) return "Trusted";
    return "Verified";
  }

  const fc = agent.reputation.feedbackCount;
  const s = agent.reputation.score;
  if (fc >= 50 && s >= 0.95) return "Elite";
  if (fc >= 10 && s >= 0.80) return "Trusted";
  return "Verified";
}

export function getTrustRatio(agent: SAIDAgent): number {
  if (agent.trustScore) {
    return agent.trustScore.score / 100;
  }
  return agent.reputation.score;
}
