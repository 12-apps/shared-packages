import { FeatureFlagsError } from "../index";
import type { FeatureFlagsApiClient } from "./api";
import type { FeatureFlagsCopy } from "./copy";

export interface FeatureFlagsWebConfig {
  /** The host's authenticated client for the mounted server surface. */
  api: FeatureFlagsApiClient;
  /** Every rendered string — REQUIRED, no defaults; pass a named pack or your own. */
  copy: FeatureFlagsCopy;
}

/** Refuses a config without the host's client, on both renderers. */
export function requireApi(config: FeatureFlagsWebConfig): FeatureFlagsApiClient {
  if (typeof config.api?.listFlags !== "function") {
    throw new FeatureFlagsError("invalid_config", "api is required — the host's client.");
  }
  return config.api;
}
