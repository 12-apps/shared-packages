/**
 * `@12-apps/billing/manifest/web` — the web capabilities.
 *
 * `surface.create` IS `createWebBilling`. There is no `areas` route: the plan
 * screen is a tab of a page the host owns, under a permission the host names.
 */
import type { AnyWebManifest } from "@12-apps/wiring";

import { createWebBilling } from "../react/create-web-billing";

export const billingWebManifest = {
  name: "@12-apps/billing",
  surface: { create: createWebBilling },
} as const satisfies AnyWebManifest;
