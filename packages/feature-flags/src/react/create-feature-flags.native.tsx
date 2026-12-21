/**
 * `createWebFeatureFlags` on React Native: the web factory's name, config and
 * `{ page }`, so a host's wiring reads the same on both platforms, with the
 * native page behind it.
 */

import type { JSX } from "react";

import { requireApi, type FeatureFlagsWebConfig } from "./config";
import type { FeatureFlagsCopy } from "./copy";
import { FeatureFlagsPage } from "./page.native";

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
