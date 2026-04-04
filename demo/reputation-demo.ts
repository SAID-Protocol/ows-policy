import { SAIDPolicy } from "../src/policy";

async function main() {
  console.log("╔════════════════════════════════════════════════════════════╗");
  console.log("║  SAID Protocol × OWS: Identity-Gated Signing Demo        ║");
  console.log("║  Hitting LIVE API — all data is real, on-chain            ║");
  console.log("╚════════════════════════════════════════════════════════════╝");
  console.log("");

  const policy = new SAIDPolicy({
    requireVerified: false,
    useDynamicLimits: true,
  });

  const strictPolicy = new SAIDPolicy({
    requireVerified: true,
    useDynamicLimits: true,
    blockAnonymous: true,
  });

  const KAI = "4yNvqCyocbyqMVWQsztXaW5iZAsnb8wQy8Ghg58uSN9Q";
  const ANON = "11111111111111111111111111111111";

  // ── Test 1: Verified agent, $25 transaction ───────────────
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("Test 1: Verified agent → $25 transaction");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("");

  const r1 = await policy.evaluate({ signerAddress: KAI, amountUSD: 25 });
  console.log(`  🔍 Wallet: ${KAI}`);
  console.log(`  💰 Amount: $25`);
  if (r1.allowed) {
    console.log("  ✅ ALLOWED");
    console.log(`     Tier: ${r1.metadata?.agentTier}`);
    console.log(`     Per-tx limit: $${r1.metadata?.spendingLimit}`);
    console.log(`     Trust score: ${r1.metadata?.trustScore ?? "N/A"}/100`);
    console.log(`     Verified: ${r1.metadata?.isVerified}`);
  } else {
    console.log(`  ❌ DENIED — ${r1.reason}`);
  }
  console.log("");

  // ── Test 2: Anonymous wallet, $0.25 (under limit) ─────
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("Test 2: Anonymous wallet → $0.25 (under $0.50 limit)");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("");

  const r2 = await policy.evaluate({ signerAddress: ANON, amountUSD: 0.25 });
  console.log(`  🔍 Wallet: ${ANON}`);
  console.log(`  💰 Amount: $0.25`);
  if (r2.allowed) {
    console.log("  ✅ ALLOWED");
    console.log(`     Tier: ${r2.metadata?.agentTier}`);
    console.log(`     Per-tx limit: $${r2.metadata?.spendingLimit}`);
  } else {
    console.log(`  ❌ DENIED — ${r2.reason}`);
  }
  console.log("");

  // ── Test 3: Anonymous wallet, $5 (over limit) ─────────
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("Test 3: Anonymous wallet → $5 (over $0.50 limit)");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("");

  const r3 = await policy.evaluate({ signerAddress: ANON, amountUSD: 5 });
  console.log(`  🔍 Wallet: ${ANON}`);
  console.log(`  💰 Amount: $5`);
  if (r3.allowed) {
    console.log("  ✅ ALLOWED");
  } else {
    console.log(`  ❌ DENIED — ${r3.reason}`);
    console.log(`     Per-tx limit: $${r3.metadata?.spendingLimit}`);
  }
  console.log("");

  // ── Test 4: Anonymous wallet, strict policy ────────────
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("Test 4: Anonymous wallet → strict policy (block anonymous)");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("");

  const r4 = await strictPolicy.evaluate({ signerAddress: ANON, amountUSD: 0.10 });
  console.log(`  🔍 Wallet: ${ANON}`);
  console.log(`  💰 Amount: $0.10`);
  if (r4.allowed) {
    console.log("  ✅ ALLOWED");
  } else {
    console.log(`  ❌ DENIED — ${r4.reason}`);
  }
  console.log("");

  // ── Test 5: Verified agent, over per-tx limit ─────────
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("Test 5: Verified agent → $100 (over per-tx limit for tier)");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("");

  const r5 = await policy.evaluate({ signerAddress: KAI, amountUSD: 100 });
  console.log(`  🔍 Wallet: ${KAI}`);
  console.log(`  💰 Amount: $100`);
  if (r5.allowed) {
    console.log("  ✅ ALLOWED");
    console.log(`     Tier: ${r5.metadata?.agentTier}`);
    console.log(`     Per-tx limit: $${r5.metadata?.spendingLimit}`);
  } else {
    console.log(`  ❌ DENIED — ${r5.reason}`);
    console.log(`     Tier: ${r5.metadata?.agentTier}`);
    console.log(`     Per-tx limit: $${r5.metadata?.spendingLimit}`);
  }
  console.log("");

  // ── Summary ──────────────────────────────────────────
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("  Spending Tiers (research-backed defaults)");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("");
  console.log("  Tier          │ Per-tx  │ Daily   │ Requirements");
  console.log("  ──────────────┼─────────┼─────────┼──────────────────────────");
  console.log("  Anonymous     │ $0.50   │ $5      │ No SAID identity");
  console.log("  Registered    │ $5      │ $25     │ Registered, not verified");
  console.log("  Verified      │ $50     │ $250    │ Verified, score <50");
  console.log("  Trusted       │ $250    │ $1,000  │ Verified, score 50-79");
  console.log("  Elite         │ $1,000  │ $5,000  │ Verified, score 80+");
  console.log("");
  console.log("  Ref: Coinbase AgentKit defaults $50/tx, $1,000/day");
  console.log("  All data from LIVE SAID API (api.saidprotocol.com)");
  console.log("");
}

main().catch(console.error);
