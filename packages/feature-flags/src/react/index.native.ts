/**
 * `@12-apps/feature-flags/react` under the `react-native` export condition:
 * every name the web index exports, with the page drawn from the native pieces
 * of `@12-apps/ui`. It never imports the web index, factory or page.
 */
export {
  createWebFeatureFlags,
  type FeatureFlagsWebConfig,
} from "./create-feature-flags.native";
export { type FeatureFlagsCopy } from "./copy";
export { PT_BR_FEATURE_FLAGS_COPY } from "./pt-BR";
export { EN_US_FEATURE_FLAGS_COPY } from "./en-US";
export { FEATURE_FLAGS_COPY } from "./locales";
export type { FeatureFlagsApiClient, FlagsIndex, GrantsPage } from "./api";
