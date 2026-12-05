/**
 * `@12-apps/health/manifest/server` — the server capabilities.
 *
 * `http.create` is `createApiHealth` itself: its routes are already the
 * wiring contract's shape, so no wire view is needed. A host binds it with
 * `{ mountPath: "/api", config: { version, checks, timeoutMs } }`.
 */
import type { AnyServerManifest } from "@12-apps/wiring";

import { createApiHealth } from "../index";

export const healthServerManifest = {
  name: "@12-apps/health",
  http: { create: createApiHealth },
} as const satisfies AnyServerManifest;
