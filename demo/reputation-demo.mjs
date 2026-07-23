/**
 * SAID Protocol × OWS: Identity-Gated Signing Demo
 *
 * Runs against LIVE API — all data is real, on-chain.
 */

import { SAIDPolicy, createPolicy, getPreset, type PresetName } from "../src/index.ts";
import { getSpendingLimits } from "../src/api.ts";

const KAI = "4yNvqCyocbyqMVWQsztXaW5iZAsnb8wQy8Ghg58uSN9Q";
const ANON = "11111111111111111111111111111111";

async function main() {
  console.log("╔════════════════════════════════════════════════════════════╗");
  console.log("║  SAID Protocol × OWS v2.0.0 — Enforcement-Aware Policy    ║");
  console.log("║  LIVE API — all data is real, on-chain                     ║");
  console.log("╚════════════════════════════════════════════════════════════╝\n");

  const balanced = createPolicy("balanced");
  const strict = createPolicy("strict");
  const permissive = createPolicy("permissive");

  // Test 1: Verified agent, small transaction
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("Test 1: Verified agent → $25 (balanced policy)\n");
  const r1 = await balanced.evaluate({ signerAddress: KAI, amountUSD: 25 });
  printResult(r1);

  // Test 2: Anonymous wallet, under limit
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("Test 2: Anonymous wallet → $0.25 (balanced policy)\n");
  const r2 = await balanced.evaluate({ signerAddress: ANON, amountUSD: 0.25 });
  printResult(r2);

  // Test 3: Anonymous wallet, over limit
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("Test 3: Anonymous wallet → $5 (balanced policy)\n");
  const r3 = await balanced.evaluate({ signerAddress: ANON, amountUSD: 5 });
  printResult(r3);

  // Test 4: Anonymous wallet, strict policy
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("Test 4: Anonymous wallet → $0.10 (strict policy)\n");
  const r4 = await strict.evaluate({ signerAddress: ANON, amountUSD: 0.10 });
  printResult(r4);

  // Test 5: Verified agent, large transaction
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("Test 5: Verified agent → $500 (balanced policy)\n");
  const r5 = await balanced.evaluate({ signerAddress: KAI, amountUSD: 500 });
  printResult(r5);

  // Test 6: Permissive policy allows more
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("Test 6: Anonymous wallet → $100 (permissive policy, $500 fixed)\n");
  const r6 = await permissive.evaluate({ signerAddress: ANON, amountUSD: 100 });
  printResult(r6);

  // Tier table
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("  SAID Protocol Spending Tiers (enforcement-aware)\n");
  console.log("  Tier          Per-tx    Daily      Notes");
  console.log("  ──────────────┬──────────┬───────────┬────────────────────────────");
  console.log("  Slashed       │ $0.00    │ $0.00     │ Economic enforcement FROZEN");
  console.log("  Anonymous     │ $0.50    │ $5.00     │ No SAID identity");
  console.log("  Registered    │ $5.00    │ $25.00    │ Not verified");
  console.log("  Verified      │ $50.00   │ $250.00   │ Score <50");
  console.log("  Trusted       │ $250.00  │ $1,000.00 │ Score 50-79");
  console.log("  Elite         │ $1,000.00│ $5,000.00 │ Score 80+\n");

  // Presets
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("  Policy Presets:\n");
  for (const p of ["strict", "balanced", "permissive", "x402"] as PresetName[]) {
    const cfg = getPreset(p);
    const lim = cfg.useDynamicLimits ? "dynamic" : `$${cfg.fixedLimitUSD}`;
    console.log(`  ${p.padEnd(14)} limit: ${lim.padEnd(10)} blockSlashed: ${cfg.blockSlashed}`);
  }
  console.log("\n  All data from LIVE SAID API (api.saidprotocol.com)\n");
}

function printResult(r: { allowed: boolean; reason?: string; metadata?: Record<string, unknown> }) {
  if (r.allowed) {
    console.log("  ✅ ALLOWED");
  } else {
    console.log(`  ❌ DENIED — ${r.reason}`);
  }
  if (r.metadata) {
    const m = r.metadata;
    if (m.agentTier) console.log(`     Tier:    ${m.agentTier}`);
    if (m.spendingLimit !== undefined) console.log(`     Limit:   $${m.spendingLimit}/tx`);
    if (m.dailyCap !== undefined) console.log(`     Daily:   $${m.dailyCap}/day`);
    if (m.trustScore !== undefined) console.log(`     Score:   ${m.trustScore}/100`);
    if (m.slashed !== undefined) console.log(`     Slashed: ${m.slashed}`);
    if (m.stakedSOL !== undefined) console.log(`     Staked:  ${m.stakedSOL} SOL`);
  }
  console.log();
}

main().catch(console.error);
