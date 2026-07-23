/**
 * Integration tests — LIVE SAID API.
 */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  SAIDPolicy, createPolicy, getPreset, SAIDApiClient, verifySAIDAgent,
} = require("../dist/index.cjs");

const KAI = "4yNvqCyocbyqMVWQsztXaW5iZAsnb8wQy8Ghg58uSN9Q";
const ANON = "11111111111111111111111111111111";

test("SAIDApiClient verifies known agent", async () => {
  const client = new SAIDApiClient();
  const agent = await client.verifyAgent(KAI);
  assert.ok(agent);
  assert.equal(agent.registered, true);
});

test("SAIDApiClient caches", async () => {
  const c = new SAIDApiClient({ cacheTtlMs: 60000 });
  const a1 = await c.verifyAgent(KAI);
  const a2 = await c.verifyAgent(KAI);
  assert.deepEqual(a1, a2);
});

test("SAIDApiClient null for unknown", async () => {
  const agent = await new SAIDApiClient().verifyAgent(ANON);
  if (agent) assert.equal(agent.registered, false);
  else assert.equal(agent, null);
});

test("verifySAIDAgent standalone works", async () => {
  const agent = await verifySAIDAgent(KAI);
  assert.ok(agent);
  assert.equal(agent.registered, true);
});

test("balanced allows verified agent $5", async () => {
  const r = await createPolicy("balanced").evaluate({ signerAddress: KAI, amountUSD: 5 });
  assert.equal(r.allowed, true);
});

test("strict blocks anonymous", async () => {
  const r = await createPolicy("strict").evaluate({ signerAddress: ANON, amountUSD: 0.1 });
  assert.equal(r.allowed, false);
});

test("permissive allows anon $1", async () => {
  const r = await createPolicy("permissive").evaluate({ signerAddress: ANON, amountUSD: 1 });
  assert.equal(r.allowed, true);
});

test("blocklist works", async () => {
  const r = await new SAIDPolicy({ blocklist: [KAI] }).evaluate({ signerAddress: KAI, amountUSD: 1 });
  assert.equal(r.allowed, false);
  assert.ok(r.reason.includes("blocklisted"));
});

test("allowlist bypasses all checks", async () => {
  const r = await new SAIDPolicy({ allowlist: [KAI], requireVerified: true, minTrustScore: 99 })
    .evaluate({ signerAddress: KAI, amountUSD: 999999 });
  assert.equal(r.allowed, true);
  assert.equal(r.metadata.agentTier, "Allowlisted");
});

test("check() pre-flight", async () => {
  const r = await createPolicy("balanced").check(KAI);
  assert.ok(r.metadata);
});

test("filterTrusted", async () => {
  const trusted = await createPolicy("balanced").filterTrusted([KAI, ANON], 0.25);
  assert.ok(trusted.includes(KAI));
});

test("evaluateBatch", async () => {
  const results = await createPolicy("balanced").evaluateBatch([
    { signerAddress: KAI, amountUSD: 1 },
    { signerAddress: KAI, amountUSD: 1 },
  ]);
  assert.equal(results.length, 2);
  assert.equal(results[0].allowed, true);
});

test("all presets valid", () => {
  for (const p of ["strict", "balanced", "permissive", "x402"]) {
    const cfg = getPreset(p);
    assert.ok(cfg);
    assert.equal(cfg.blockSlashed, true);
  }
});
