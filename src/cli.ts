#!/usr/bin/env node

/**
 * SAID Policy CLI — Identity-gated transaction policy tool
 *
 * Usage:
 *   said-policy check <wallet> [--amount <USD>] [--preset strict|balanced|permissive|x402]
 *   said-policy batch <wallet1,wallet2,...> [--preset balanced]
 *   said-policy tier <wallet>
 *   said-policy limits
 */

import { SAIDPolicy, createPolicy, getPreset, type PresetName } from "./index";
import { verifySAIDAgent, getTierName, getSpendingLimits } from "./api";

const args = process.argv.slice(2);
const command = args[0];

function parseFlags(args: string[]): Record<string, string> {
  const flags: Record<string, string> = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith("--")) {
      const key = args[i].slice(2);
      flags[key] = args[i + 1] ?? "true";
      i++;
    }
  }
  return flags;
}

async function main() {
  const flags = parseFlags(args.slice(1));

  switch (command) {
    case "check": {
      const wallet = args[1];
      if (!wallet) {
        console.error("Usage: said-policy check <wallet> [--amount <USD>] [--preset strict]");
        process.exit(1);
      }
      const amount = flags.amount ? parseFloat(flags.amount) : undefined;
      const preset = (flags.preset as PresetName) || "balanced";
      const policy = createPolicy(preset);
      const result = await policy.evaluate({ signerAddress: wallet, amountUSD: amount });

      console.log(`\n  Wallet:  ${wallet}`);
      console.log(`  Policy:  ${preset}`);
      if (amount) console.log(`  Amount:  $${amount}`);

      if (result.allowed) {
        console.log(`  Result:  ✅ ALLOWED`);
      } else {
        console.log(`  Result:  ❌ DENIED`);
        console.log(`  Reason:  ${result.reason}`);
      }
      if (result.metadata) {
        console.log(`  Tier:    ${result.metadata.agentTier ?? "N/A"}`);
        console.log(`  Score:   ${result.metadata.trustScore ?? "N/A"}/100`);
        console.log(`  Limit:   $${result.metadata.spendingLimit ?? "N/A"}/tx`);
        console.log(`  Daily:   $${result.metadata.dailyCap ?? "N/A"}/day`);
        console.log(`  Staked:  ${result.metadata.stakedSOL ?? 0} SOL`);
        console.log(`  Slashed: ${result.metadata.slashed ?? false}`);
      }
      console.log();
      break;
    }

    case "batch": {
      const walletsArg = args[1];
      if (!walletsArg) {
        console.error("Usage: said-policy batch <wallet1,wallet2,...> [--preset balanced]");
        process.exit(1);
      }
      const wallets = walletsArg.split(",").map((w) => w.trim());
      const preset = (flags.preset as PresetName) || "balanced";
      const policy = createPolicy(preset);
      const results = await policy.evaluateBatch(
        wallets.map((w) => ({ signerAddress: w })),
      );

      console.log(`\n  Preset: ${preset}\n`);
      console.log("  Wallet                                              Status");
      console.log("  ────────────────────────────────────────────────────────────────────");
      for (let i = 0; i < wallets.length; i++) {
        const status = results[i].allowed
          ? `✅ ${results[i].metadata?.agentTier ?? "OK"}`
          : `❌ ${results[i].reason?.slice(0, 40) ?? "Denied"}`;
        console.log(`  ${wallets[i].padEnd(50)} ${status}`);
      }
      console.log();
      break;
    }

    case "tier": {
      const wallet = args[1];
      if (!wallet) {
        console.error("Usage: said-policy tier <wallet>");
        process.exit(1);
      }
      const agent = await verifySAIDAgent(wallet);
      if (!agent) {
        console.log(`\n  No SAID identity for ${wallet}\n`);
        process.exit(0);
      }
      console.log(`\n  Wallet:  ${wallet}`);
      console.log(`  Tier:    ${getTierName(agent)}`);
      console.log(`  Score:   ${agent.trustScore?.score ?? agent.reputation.score}/100`);
      console.log(`  Limits:  $${getSpendingLimits(agent).perTransaction}/tx, $${getSpendingLimits(agent).dailyCap}/day`);
      console.log(`  Staked:  ${agent.stakedSOL ?? 0} SOL`);
      console.log(`  Slashed: ${agent.slashed ?? false}\n`);
      break;
    }

    case "limits": {
      console.log("\n  SAID Protocol Spending Tiers (research-backed)\n");
      console.log("  Tier          Per-tx    Daily      Requirements");
      console.log("  ──────────────┬──────────┬───────────┬──────────────────────────────");
      console.log("  Slashed       │ $0.00    │ $0.00     │ Economic enforcement (FROZEN)");
      console.log("  Anonymous     │ $0.50    │ $5.00     │ No SAID identity");
      console.log("  Registered    │ $5.00    │ $25.00    │ Registered, not verified");
      console.log("  Verified      │ $50.00   │ $250.00   │ Verified, score <50");
      console.log("  Trusted       │ $250.00  │ $1,000.00 │ Verified, score 50-79");
      console.log("  Elite         │ $1,000.00│ $5,000.00 │ Verified, score 80+");
      console.log("\n  Ref: Coinbase AgentKit defaults $50/tx, $1,000/day");
      console.log("  Data from LIVE SAID API (api.saidprotocol.com)\n");
      break;
    }

    case "presets": {
      const presets: PresetName[] = ["strict", "balanced", "permissive", "x402"];
      console.log("\n  SAID Policy Presets:\n");
      for (const p of presets) {
        const cfg = getPreset(p);
        console.log(`  ${p.padEnd(14)}`);
        console.log(`    requireVerified: ${cfg.requireVerified}`);
        console.log(`    minTrustScore:   ${cfg.minTrustScore}`);
        console.log(`    blockSlashed:    ${cfg.blockSlashed}`);
        console.log(`    minStakeSOL:     ${cfg.minStakeSOL}`);
        console.log(`    blockAnonymous:  ${cfg.blockAnonymous}`);
        console.log();
      }
      break;
    }

    default:
      console.log(`
  SAID Policy CLI — Identity-gated transaction policy

  Usage:
    said-policy check <wallet> [--amount <USD>] [--preset strict|balanced|permissive|x402]
    said-policy batch <w1,w2,...> [--preset balanced]
    said-policy tier <wallet>
    said-policy limits
    said-policy presets

  Commands:
    check     Evaluate a single wallet against policy
    batch     Evaluate multiple wallets at once
    tier      Show trust tier and limits for a wallet
    limits    Display all spending tiers
    presets   Show available policy presets

  Data from LIVE SAID API (api.saidprotocol.com)
`);
  }
}

main().catch((err) => {
  console.error("Error:", err);
  process.exit(1);
});
