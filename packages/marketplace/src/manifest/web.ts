/**
 * `@12-apps/marketplace/manifest/web` — the web capabilities.
 *
 * `surface` is `createWebMarketplace`: the connections card a host renders
 * inside its own marketplaces settings page, and the marketplace facts it
 * mounts on its order screen (`order`). A plain object checked by
 * `satisfies`, so the package never loads `@12-apps/wiring` at runtime.
 */

import type { AnyWebManifest } from "@12-apps/wiring";

import { createWebMarketplace } from "../react";

export const marketplaceWebManifest = {
  name: "@12-apps/marketplace",
  surface: { create: createWebMarketplace },
} as const satisfies AnyWebManifest;
