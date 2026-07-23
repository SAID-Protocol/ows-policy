// ── Main exports ────────────────────────────────────────────────────────────

export { SAIDPolicy, createPolicy, getPreset } from "./policy";
export type {
  SAIDPolicyConfig,
  TransactionRequest,
  PolicyResult,
  PresetName,
} from "./policy";

// ── API exports ─────────────────────────────────────────────────────────────

export {
  SAIDApiClient,
  verifySAIDAgent,
  calculateSpendingLimit,
  getSpendingLimits,
  getTierName,
  getTrustRatio,
} from "./api";
export type {
  SAIDAgent,
  TrustScore,
  SpendingLimits,
  SAIDApiClientOptions,
} from "./api";
