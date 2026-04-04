import { SAIDPolicy } from "../src/policy";

async function main() {
  console.log("╔════════════════════════════════════════════════════════════╗");
  console.log("║  SAID Protocol × OWS: Identity-Gated Signing Demo        ║");
  console.log("╚════════════════════════════════════════════════════════════╝");
  console.log("");

  const policy = new SAIDPolicy({
    requireVerified: false,
    useDynamicLimits: true,
  });

  // Test 1: Verified agent (Kai)
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("Test 1: Transaction from VERIFIED agent");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("");

  const result1 = await policy.evaluate({
    signerAddress: "4yNvqCyocbyqMVWQsztXaW5iZAsnb8wQy8Ghg58uSN9Q",
    amountUSD: 25,
  });

  console.log(`🔍 Checking wallet: 4yNvqCyocbyqMVWQsztXaW5iZAsnb8wQy8Ghg58uSN9Q`);
  
  if (result1.allowed) {
    console.log("✅ TRANSACTION ALLOWED");
    console.log(`   Agent Tier: ${result1.metadata?.agentTier}`);
    console.log(`   Spending Limit: $${result1.metadata?.spendingLimit}`);
    console.log(`   Trust Score: ${result1.metadata?.trustScore || "N/A"}`);
    console.log(`   Verified: ${result1.metadata?.isVerified}`);
  } else {
    console.log(`❌ TRANSACTION DENIED`);
    console.log(`   Reason: ${result1.reason}`);
  }
  console.log("");

  // Test 2: Anonymous wallet under limit
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("Test 2: Anonymous wallet UNDER LIMIT");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("");

  const result2 = await policy.evaluate({
    signerAddress: "11111111111111111111111111111111",
    amountUSD: 0.5,
  });

  console.log(`🔍 Checking wallet: 11111111111111111111111111111111`);
  console.log(`   Transaction amount: $0.50`);
  
  if (result2.allowed) {
    console.log("✅ TRANSACTION ALLOWED");
    console.log(`   Agent Tier: ${result2.metadata?.agentTier}`);
    console.log(`   Spending Limit: $${result2.metadata?.spendingLimit}`);
  } else {
    console.log(`❌ TRANSACTION DENIED`);
    console.log(`   Reason: ${result2.reason}`);
  }
  console.log("");

  // Test 3: Anonymous wallet exceeding limit
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("Test 3: Anonymous wallet EXCEEDING LIMIT");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("");

  const result3 = await policy.evaluate({
    signerAddress: "11111111111111111111111111111111",
    amountUSD: 5,
  });

  console.log(`🔍 Checking wallet: 11111111111111111111111111111111`);
  console.log(`   Transaction amount: $5`);
  
  if (result3.allowed) {
    console.log("✅ TRANSACTION ALLOWED");
    console.log(`   Agent Tier: ${result3.metadata?.agentTier}`);
    console.log(`   Spending Limit: $${result3.metadata?.spendingLimit}`);
  } else {
    console.log(`❌ TRANSACTION DENIED`);
    console.log(`   Reason: ${result3.reason}`);
    console.log(`   Spending Limit: $${result3.metadata?.spendingLimit}`);
  }
  console.log("");

  // Test 4: Verified agent exceeding limit
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("Test 4: Verified agent EXCEEDING LIMIT");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("");

  const result4 = await policy.evaluate({
    signerAddress: "4yNvqCyocbyqMVWQsztXaW5iZAsnb8wQy8Ghg58uSN9Q",
    amountUSD: 500,
  });

  console.log(`🔍 Checking wallet: 4yNvqCyocbyqMVWQsztXaW5iZAsnb8wQy8Ghg58uSN9Q`);
  console.log(`   Transaction amount: $500`);
  
  if (result4.allowed) {
    console.log("✅ TRANSACTION ALLOWED");
    console.log(`   Agent Tier: ${result4.metadata?.agentTier}`);
    console.log(`   Spending Limit: $${result4.metadata?.spendingLimit}`);
  } else {
    console.log(`❌ TRANSACTION DENIED`);
    console.log(`   Reason: ${result4.reason}`);
    console.log(`   Agent Tier: ${result4.metadata?.agentTier}`);
    console.log(`   Spending Limit: $${result4.metadata?.spendingLimit}`);
  }
  console.log("");

  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("Demo Complete");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
}

main().catch(console.error);
