/**
 * The one thing this package exposes to a frontend host.
 *
 * Returns a single component under the name `page`, mirroring the backend
 * half's `routes` (the report-builder convention). The host supplies only
 * what is genuinely its own: how to reach the API, and — for a non-pt-BR
 * host — the copy. Members are component TYPES: the host memoises per config
 * identity, which the wiring consumer's binder does once.
 */

import type { JSX } from "react";

import { requireApi, type FeatureFlagsWebConfig } from "./config";
import type { FeatureFlagsCopy } from "./copy";
import { FeatureFlagsPage } from "./page";

export type { FeatureFlagsWebConfig } from "./config";

export function createWebFeatureFlags(config: FeatureFlagsWebConfig): {
  page: () => JSX.Element;
} {
  const api = requireApi(config);
  const copy: FeatureFlagsCopy = config.copy;

  function FeatureFlags(): JSX.Element {
    return <FeatureFlagsPage api={api} copy={copy} />;
  }

  return { page: FeatureFlags };
}
