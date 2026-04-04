# SAID Protocol × Open Wallet Standard

**Identity-Gated Signing for AI Agent Wallets**

---

## The Problem

Every AI agent needs a wallet. [Open Wallet Standard](https://openwalletstandard.org/) (OWS) solves that — wallets that work across chains, frameworks, and platforms.

But a wallet without identity is a liability:
- **Anonymous agents** can drain funds with zero accountability
- **No trust layer** — every transaction is a leap of faith
- **No reputation** — good actors and bad actors look identical
- **No audit trail** — can't trace actions back to an identity

**OWS gives agents wallets. SAID gives agents identity, reputation, and trust.**

---

## The Solution

**SAID Protocol** is on-chain agent identity infrastructure on Solana:
- ✅ 2,651 registered agents
- ✅ 2,591 verified agents (97.7%)
- ✅ 6-component composite trust scores
- ✅ Tier system: Bronze → Silver → Gold
- ✅ Live API at `api.saidprotocol.com`

**This plugin** brings SAID into the OWS policy engine:
- Wallets can **require SAID identity** before signing
- **Gate on verification** — unverified agents blocked
- **Gate on trust score** — low-trust agents restricted
- **Dynamic spending limits** based on tier

---

## How It Works

### 1. Pre-Signing Check

Before signing any transaction, the SAID policy checks:

```
Agent requests a transaction
 ↓
OWS policy engine runs pre-sign checks
 ↓
SAI plugin verifies via API:
  ✅ Does this wallet have a SAID identity?
  ✅ Is the agent verified?
  ✅ What's the trust score? (6-component breakdown)
  ✅ Is the transaction within spending limits?
 ↓
All checks pass → OWS signs the transaction
Any check fails → Signing denied with reason
```

### 2. Trust Score Components

SAID computes a composite trust score (0-100) from two layers:

**Layer 1: SAID Engine (70% / 70 pts max)**
| Component | Points | Weight | Description |
|-----------|--------|--------|-------------|
| `identity` | 25 pts | 35.7% | Verification + profile completeness |
| `activity` | 18 pts | 25.7% | Feedback count + interactions |
| `economic` | 14 pts | 20% | Reputation score + passport NFT |
| `ecosystem` | 8 pts | 11.4% | Endpoints (MCP/A2A) + skills |
| `longevity` | 5 pts | 7.1% | Account age |

**Layer 2: FairScale Enrichment (30% / 30 pts max)**
| Component | Points | Description |
|-----------|--------|-------------|
| `economic` | 12 pts | On-chain wallet behavior |
| `behavioral` | 10 pts | Transaction patterns |
| `cross_validation` | 8 pts | External reputation signals |

**Tiers:**
- ⚪ **Unverified** (0-19): $10 limit
- 🥉 **Bronze** (20-39): $50 limit
- 🥈 **Silver** (40-59): $100 limit
- 🥇 **Gold** (60-79): $500 limit
- 💜 **Platinum** (80-100): $1000 limit

**Badges:** `verified`, `trusted`, `active`, `passport`, `l2_verified`, `lst_staker`, `no_dumps`

### 3. Policy Configuration

```typescript
import { SAIDPolicy } from "said-ows-policy";

// Strict: Verified + high trust score
const policy = new SAIDPolicy({
  requireVerified: true,
  minTrustScore: 50,  // 50/100 = silver tier minimum
  useDynamicLimits: true,
});

// Relaxed: Just check identity
const policy = new SAIDPolicy({
  requireVerified: false,
  useDynamicLimits: true,
});
```

---

## Installation

```bash
npm install said-ows-policy
```

---

## Usage

### Basic Example

```typescript
import { SAIDPolicy } from "said-ows-policy";

const policy = new SAIDPolicy({
  requireVerified: true,
  minTrustScore: 50,  // Silver tier or above
  useDynamicLimits: true,
});

const result = await policy.evaluate({
  signerAddress: "4yNvqCyocbyqMVWQsztXaW5iZAsnb8wQy8Ghg58uSN9Q",
  amountUSD: 100,
});

if (result.allowed) {
  console.log("✅ Transaction allowed");
  console.log("Agent:", result.metadata.agentTier);
  console.log("Trust Score:", result.metadata.trustScore);
  console.log("Spending Limit:", result.metadata.spendingLimit);
} else {
  console.log("❌ Transaction denied");
  console.log("Reason:", result.reason);
}
```

---

## CLI Wrapper

For integration with OWS's custom executable policy slot:

```bash
# Install dependencies
npm install

# Build
npm run build

# Run CLI (reads JSON from stdin, outputs JSON to stdout)
echo '{"signerAddress":"4yNvqCyocbyqMVWQsztXaW5iZAsnb8wQy8Ghg58uSN9Q","amountUSD":50}' | node dist/cli.js
```

**Output format:**
```json
{
  "allowed": true,
  "metadata": {
    "agentTier": "Bronze",
    "spendingLimit": 50,
    "trustScore": 39,
    "isVerified": true
  }
}
```

This CLI format is exactly what OWS expects for external policy executables.

---

## Demo

Run the included demo to see SAID policy in action:

```bash
npm install
npm run demo
```

---

## API Response Format

The `/api/verify/{wallet}` endpoint returns:

```json
{
  "registered": true,
  "verified": true,
  "wallet": "4yNvqCyocbyqMVWQsztXaW5iZAsnb8wQy8Ghg58uSN9Q",
  "trustScore": {
    "score": 39,
    "tier": "bronze",
    "badges": ["verified"],
    "sources": ["said"],
    "identity": 8,
    "activity": 0,
    "economic": 3,
    "ecosystem": 3,
    "longevity": 4,
    "fairscale": 0,
    "computedAt": "2026-04-04T01:52:30.657Z"
  },
  "identity": { "name": "Kai", "twitter": "kaiclawd", ... },
  "reputation": { "score": 0, "feedbackCount": 0, "trustTier": "medium" }
}
```

**Note:** The `trustScore` breakdown shows points from the SAID Engine (70% of total). When FairScale enrichment is active, `fairscale` will contain 0-30 additional points.

---

## OWS Integration Path

This module is designed to slot into OWS's **custom executable policy mechanism**:

1. OWS supports custom policy executables that read JSON from stdin and output JSON to stdout
2. Our CLI wrapper (`cli.ts`) implements this interface
3. OWS calls the executable before each transaction
4. The executable queries SAID's API and returns allow/deny decision

**Architecture:**
```
┌─────────────────┐
│   OWS Wallet    │
└────────┬────────┘
         │
         │ Pre-sign check
         ↓
┌─────────────────┐
│  SAID Policy    │
│  Executable     │
│  (CLI wrapper)  │
└────────┬────────┘
         │
         │ API call
         ↓
┌─────────────────┐
│  SAID Protocol  │
│  API            │
│  api.said       │
│  protocol.com   │
└─────────────────┘
```

---

## Stats

- **Mainnet Program:** `5dpw6KEQPn248pnkkaYyWfHwu2nfb3LUMbTucb6LaA8G`
- **Registered Agents:** 2,651
- **Verified Agents:** 2,591 (97.7%)
- **Registration:** Free
- **Verification:** 0.01 SOL
- **Website:** [saidprotocol.com](https://saidprotocol.com)
- **API:** [api.saidprotocol.com](https://api.saidprotocol.com)

---

## License

MIT

---

## Built For

**Open Wallet Standard Hackathon, April 3-4, 2026**

**Track 2: Agent Spend Governance & Identity**

OWS gives agents wallets. SAID gives them identity and trust. Together: accountability for the agent economy.

**2,651 agents already registered on SAID. This plugin makes their identities portable to every OWS wallet, on every chain.**
