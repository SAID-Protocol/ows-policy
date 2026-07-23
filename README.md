# SAID Protocol × OWS — Identity-Gated Signing with Enforcement

> **Block slashed agents. Require minimum stake. Gate transactions by trust tier.**
>
> The only policy engine that uses SAID Protocol's **staking/slashing enforcement data** for transaction-level access control.

## What's New in v2.0.0

- 🛡️ **Slashing awareness** — Slashed agents get $0/tx, $0/day (FROZEN)
- 💰 **Stake requirements** — Require minimum SOL staked as economic collateral
- 🎯 **4 preset policies** — `strict`, `balanced`, `permissive`, `x402`
- 📋 **Allowlist/blocklist** — Bypass for partners, hard-block bad actors
- 🔄 **TTL caching + retry** — 5min cache, exponential backoff on failures
- 📦 **Dual CJS/ESM** — Works in any Node.js project
- 🔧 **Real CLI** — `said-policy check/batch/tier/limits/presets`
- ✅ **28 tests** — 15 unit + 13 integration against live API

## Installation

```bash
npm install said-ows-policy
```

## Quick Start

```typescript
import { createPolicy } from "said-ows-policy";

// Use a preset
const policy = createPolicy("strict");

// Evaluate a transaction
const result = await policy.evaluate({
  signerAddress: "4yNvqCyocbyqMVWQsztXaW5iZAsnb8wQy8Ghg58uSN9Q",
  amountUSD: 50,
});

if (result.allowed) {
  console.log("✅ Transaction approved");
  console.log(`Tier: ${result.metadata.agentTier}`);
  console.log(`Limit: $${result.metadata.spendingLimit}/tx`);
} else {
  console.log(`❌ Blocked: ${result.reason}`);
}
```

## Policy Presets

| Preset | Verified Required | Min Score | Block Slashed | Min Stake | Anonymous |
|--------|:-:|:-:|:-:|:-:|:-:|
| `strict` | ✅ | 50 | ✅ | 1 SOL | ❌ Blocked |
| `balanced` | ❌ | 0 | ✅ | 0 | ✅ $0.50/tx |
| `permissive` | ❌ | 0 | ✅ | 0 | ✅ $500/tx fixed |
| `x402` | ❌ | 0 | ✅ | 0 | ✅ Dynamic, $1K/day cap |

## Spending Tiers

| Tier | Per-Tx | Daily | Requirements |
|------|--------|-------|-------------|
| **Slashed** | $0.00 | $0.00 | Economic enforcement (FROZEN) |
| **Anonymous** | $0.50 | $5.00 | No SAID identity |
| **Registered** | $5.00 | $25.00 | Registered, not verified |
| **Verified** | $50.00 | $250.00 | Verified, score <50 |
| **Trusted** | $250.00 | $1,000.00 | Verified, score 50-79 |
| **Elite** | $1,000.00 | $5,000.00 | Verified, score 80+ |

*Reference: Coinbase AgentKit defaults to $50/tx, $1,000/day*

## Custom Policies

```typescript
import { SAIDPolicy } from "said-ows-policy";

const policy = new SAIDPolicy({
  requireVerified: true,
  minTrustScore: 60,
  blockSlashed: true,
  minStakeSOL: 5,
  maxDailyUSD: 2000,
  allowlist: ["PARTNER_WALLET_HERE"],
  blocklist: ["KNOWN_BAD_ACTOR"],
});
```

## Batch Operations

```typescript
// Check multiple wallets at once
const results = await policy.evaluateBatch([
  { signerAddress: "WALLET_1", amountUSD: 100 },
  { signerAddress: "WALLET_2", amountUSD: 50 },
]);

// Filter to only trusted wallets
const trusted = await policy.filterTrusted(["WALLET_1", "WALLET_2", "WALLET_3"], 10);
```

## CLI

```bash
# Check a wallet against a policy
said-policy check 4yNvqCyocbyqMVWQsztXaW5iZAsnb8wQy8Ghg58uSN9Q --amount 50 --preset strict

# Batch check
said-policy batch "WALLET_1,WALLET_2,WALLET_3" --preset balanced

# Show tier for a wallet
said-policy tier 4yNvqCyocbyqMVWQsztXaW5iZAsnb8wQy8Ghg58uSN9Q

# Show all spending tiers
said-policy limits

# Show all presets
said-policy presets
```

## SAIDApiClient

For direct API access without policy evaluation:

```typescript
import { SAIDApiClient } from "said-ows-policy";

const client = new SAIDApiClient({
  baseUrl: "https://api.saidprotocol.com",
  cacheTtlMs: 300000, // 5 minutes
  retries: 2,
});

const agent = await client.verifyAgent("WALLET");
console.log(agent.verified, agent.trustScore, agent.slashed);
```

## Why This Matters

SAID Protocol is the **only** project with on-chain economic enforcement (staking/slashing) for AI agents. Every other policy engine uses static limits or reputation-only scoring. SAID's enforcement data means:

- **Slashed agents are FROZEN** — they cannot transact through any OWS-integrated system
- **Staked agents are more trustworthy** — they have economic skin in the game
- **Trust scores are dynamic** — based on real on-chain behavior, not just reviews

**The pitch:** *Coinbase sets $50/tx for everyone. SAID sets $0 for bad agents and $1,000 for trusted ones.*

## License

MIT © SAID Protocol
