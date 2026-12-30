import type { AnyServerManifest } from "@12-apps/wiring";

import { consentManifest } from "./manifest";
import { createApiConsent } from "./server";

/** `@12-apps/consent/manifest/server`: the `http` capability. */
export const consentServerManifest = {
  name: consentManifest.name,
  http: { create: createApiConsent },
} as const satisfies AnyServerManifest;
