import { SAIDPolicy } from "../src/policy";

async function main() {
  console.log("╔════════════════════════════════════════════════════════════╗");
  console.log("║  SAID Protocol × OWS: Identity-Gated Signing Demo        ║");
  console.log("║  Industry-aligned limits (Coinbase, x402, Chimoney)       ║");
  console.log("╚════════════════════════════════════════════════════════════╝");
  console.log("");

  const policy = new SAIDPolicy({
    requireVerified: false,
    useDynamicLimits: true,
  });

  // Test 1: Verified agent (Kai - Bronze tier, score 39)
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("Test 1: VERIFIED agent (Bronze tier)");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("");

  const result1 = await policy.evaluate({
    signerAddress: "4yNvqCyocbyqMVWQsztXaW5iZAsnb8wQy8Ghg58uSN9Q",
    amountUSD: 25,
  });

  console.log(`🔍 Wallet: 4yNvqCyocbyqMVWQsztXaW5iZAsnb8wQy8Ghg58uSN9Q`);
  console.log(`   Amount: $25`);
  
  if (result1.allowed) {
    console.log("✅ ALLOWED");
    console.log(`   Tier: ${result1.metadata?.agentTier}`);
    console.log(`   Per-Tx: $${result1.metadata?.perTxLimit} | Daily: $${result1.metadata?.dailyCap}`);
    console.log(`   Remaining today: $${result1.metadata?.dailyRemaining}`);
  } else {
    console.log(`❌ DENIED: ${result1.reason}`);
  }
  console.log("");

  // Test 2: Anonymous wallet under limit
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("Test 2: ANONYMOUS under limit ($0.25)");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("");

  const result2 = await policy.evaluate({
    signerAddress: "11111111111111111111111111111111",
    amountUSD: 0.25,
  });

  console.log(`🔍 Wallet: 11111111111111111111111111111111`);
  console.log(`   Amount: $0.25`);
  
  if (result2.allowed) {
    console.log("✅ ALLOWED");
    console.log(`   Tier: ${result2.metadata?.agentTier}`);
    console.log(`   Per-Tx: $${result2.metadata?.perTxLimit} | Daily: $${result2.metadata?.dailyCap}`);
  } else {
    console.log(`❌ DENIED: ${result2.reason}`);
  }
  console.log("");

  // Test 3: Anonymous wallet exceeding per-tx limit
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("Test 3: ANONYMOUS exceeds per-tx limit ($2.00)");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("");

  const result3 = await policy.evaluate({
    signerAddress: "11111111111111111111111111111112",
    amountUSD: 2.00,
  });

  console.log(`🔍 Wallet: 11111111111111111111111111111112`);
  console.log(`   Amount: $2.00 (limit: $0.50)`);
  
  if (result3.allowed) {
    console.log("✅ ALLOWED");
    console.log(`   Tier: ${result3.metadata?.agentTier}`);
  } else {
    console.log(`❌ DENIED: ${result3.reason}`);
  }
  console.log("");

  // Test 4: Verified agent exceeding per-tx limit
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("Test 4: VERIFIED exceeds per-tx limit ($500)");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("");

  const result4 = await policy.evaluate({
    signerAddress: "4yNvqCyocbyqMVWQsztXaW5iZAsnb8wQy8Ghg58uSN9Q",
    amountUSD: 500,
  });

  console.log(`🔍 Wallet: 4yNvqCyocbyqMVWQsztXaW5iZAsnb8wQy8Ghg58uSN9Q`);
  console.log(`   Amount: $500 (Bronze limit: $50/tx)`);
  
  if (result4.allowed) {
    console.log("✅ ALLOWED");
    console.log(`   Tier: ${result4.metadata?.agentTier}`);
  } else {
    console.log(`❌ DENIED: ${result4.reason}`);
    console.log(`   Tier: ${result4.metadata?.agentTier} | Per-Tx: $${result4.metadata?.perTxLimit}`);
  }
  console.log("");

  // Test 5: Daily cap simulation
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("Test 5: DAILY CAP enforcement (simulate spending)");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("");

  // Simulate some spending
  policy.recordSpend("4yNvqCyocbyqMVWQsztXaW5iZAsnb8wQy8Ghg58uSN9Q", 200);
  console.log(`📊 Recorded $200 spend for Kai (Bronze daily cap: $250)`);

  const result5 = await policy.evaluate({
    signerAddress: "4yNvqCyocbyqMVWQsztXaW5iZAsnb8wQy8Ghg58uSN9Q",
    amountUSD: 75,
  });

  console.log(`🔍 Attempting $75 more...`);
  
  if (result5.allowed) {
    console.log("✅ ALLOWED");
    console.log(`   Remaining: $${result5.metadata?.dailyRemaining}`);
  } else {
    console.log(`❌ DENIED: ${result5.reason}`);
  }
  console.log("");

  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("Demo Complete — Industry-aligned limits protect against:");
  console.log("  • Single catastrophic transfers (per-tx caps)");
  console.log("  • Slow drains via many small txs (daily caps)");
  console.log("  • Reference: Lobstar Wilde incident ($450K lost, Feb 2026)");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
}

main().catch(console.error);
