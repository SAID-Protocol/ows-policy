/**
 * Unit tests for ows-policy — tests policy logic without API calls.
 */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  getPreset,
  createPolicy,
  SAIDPolicy,
  getSpendingLimits,
  getTierName,
  calculateSpendingLimit,
} = require("../dist/index.cjs");

// Test fixtures
const eliteAgent = {
  registered: true, verified: true, wallet: "ELITE",
  reputation: { score: 0.98, feedbackCount: 80, trustTier: "gold" },
  trustScore: { score: 90, tier: "gold", badges: ["verified"], sources: ["said"], identity: 9, activity: 8, economic: 9, ecosystem: 7, longevity: 8, fairscale: 8, computedAt: "2026-07-22T00:00:00Z" },
  stakedSOL: 50, slashed: false,
};
const trustedAgent = {
  registered: true, verified: true, wallet: "TRUST",
  reputation: { score: 0.85, feedbackCount: 25, trustTier: "silver" },
  trustScore: { score: 65, tier: "silver", badges: ["verified"], sources: ["said"], identity: 7, activity: 6, economic: 5, ecosystem: 6, longevity: 5, fairscale: 6, computedAt: "2026-07-22T00:00:00Z" },
  stakedSOL: 10, slashed: false,
};
const verifiedAgent = {
  registered: true, verified: true, wallet: "VERIF",
  reputation: { score: 0.5, feedbackCount: 3, trustTier: "bronze" },
  trustScore: { score: 30, tier: "bronze", badges: ["verified"], sources: ["said"], identity: 5, activity: 3, economic: 2, ecosystem: 3, longevity: 2, fairscale: 3, computedAt: "2026-07-22T00:00:00Z" },
  stakedSOL: 0, slashed: false,
};
const slashedAgent = {
  registered: true, verified: true, wallet: "SLASH",
  reputation: { score: 0.1, feedbackCount: 5, trustTier: "unranked" },
  trustScore: { score: 5, tier: "unranked", badges: [], sources: ["said"], identity: 1, activity: 1, economic: 0, ecosystem: 1, longevity: 1, fairscale: 0, computedAt: "2026-07-22T00:00:00Z" },
  stakedSOL: 0, slashed: true,
};
const unregisteredAgent = {
  registered: false, verified: false, wallet: "UNREG",
  reputation: { score: 0, feedbackCount: 0, trustTier: "unranked" },
  slashed: false,
};

// Preset tests
test("getPreset returns correct configs", () => {
  const strict = getPreset("strict");
  assert.equal(strict.requireVerified, true);
  assert.equal(strict.minTrustScore, 50);
  assert.equal(strict.blockSlashed, true);
  assert.equal(strict.minStakeSOL, 1);
  const balanced = getPreset("balanced");
  assert.equal(balanced.requireVerified, false);
  assert.equal(balanced.blockSlashed, true);
  const permissive = getPreset("permissive");
  assert.equal(permissive.useDynamicLimits, false);
  assert.equal(permissive.fixedLimitUSD, 500);
  const x402 = getPreset("x402");
  assert.equal(x402.maxDailyUSD, 1000);
});

test("createPolicy accepts preset name", () => {
  assert.ok(createPolicy("strict") instanceof SAIDPolicy);
});

test("createPolicy accepts config object", () => {
  assert.ok(createPolicy({ minTrustScore: 75 }) instanceof SAIDPolicy);
});

test("createPolicy accepts preset with overrides", () => {
  const p = createPolicy("balanced", { minStakeSOL: 5 });
  assert.equal(p.getConfig().minStakeSOL, 5);
  assert.equal(p.getConfig().blockSlashed, true);
});

// Tier tests
test("getTierName returns correct tiers", () => {
  assert.equal(getTierName(eliteAgent), "Elite");
  assert.equal(getTierName(trustedAgent), "Trusted");
  assert.equal(getTierName(verifiedAgent), "Verified");
  assert.equal(getTierName(slashedAgent), "Slashed");
  assert.equal(getTierName(unregisteredAgent), "Anonymous");
  assert.equal(getTierName(null), "Anonymous");
});

// Spending limit tests
test("Elite limits", () => {
  const l = getSpendingLimits(eliteAgent);
  assert.equal(l.perTransaction, 1000);
  assert.equal(l.dailyCap, 5000);
});

test("Trusted limits", () => {
  const l = getSpendingLimits(trustedAgent);
  assert.equal(l.perTransaction, 250);
  assert.equal(l.dailyCap, 1000);
});

test("Verified limits", () => {
  const l = getSpendingLimits(verifiedAgent);
  assert.equal(l.perTransaction, 50);
  assert.equal(l.dailyCap, 250);
});

test("Slashed agents get ZERO limits", () => {
  const l = getSpendingLimits(slashedAgent);
  assert.equal(l.perTransaction, 0);
  assert.equal(l.dailyCap, 0);
});

test("Anonymous micro limits", () => {
  const l = getSpendingLimits(null);
  assert.equal(l.perTransaction, 0.50);
  assert.equal(l.dailyCap, 5);
});

test("Unregistered gets anonymous limits", () => {
  const l = getSpendingLimits(unregisteredAgent);
  assert.equal(l.perTransaction, 0.50);
  assert.equal(l.dailyCap, 5);
});

test("calculateSpendingLimit", () => {
  assert.equal(calculateSpendingLimit(eliteAgent), 1000);
  assert.equal(calculateSpendingLimit(slashedAgent), 0);
  assert.equal(calculateSpendingLimit(null), 0.50);
});

// Policy config tests
test("Default config blocks slashed", () => {
  assert.equal(new SAIDPolicy().getConfig().blockSlashed, true);
});

test("updateConfig merges", () => {
  const p = new SAIDPolicy();
  p.updateConfig({ minTrustScore: 75, minStakeSOL: 10 });
  const c = p.getConfig();
  assert.equal(c.minTrustScore, 75);
  assert.equal(c.minStakeSOL, 10);
  assert.equal(c.blockSlashed, true);
});

test("allowlist/blocklist as arrays", () => {
  const p = new SAIDPolicy({ allowlist: ["A"], blocklist: ["B"] });
  const c = p.getConfig();
  assert.ok(Array.isArray(c.allowlist));
  assert.ok(Array.isArray(c.blocklist));
  assert.equal(c.allowlist.length, 1);
  assert.equal(c.blocklist.length, 1);
});
