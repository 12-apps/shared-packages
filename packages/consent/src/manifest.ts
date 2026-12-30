import type { PackageManifest } from "@12-apps/wiring";

/**
 * `@12-apps/consent/manifest`: a buyer's marketing consent, per store.
 *
 * `http` is the buyer's own list and switch, the sign-up tick and the
 * unsubscribe link; `db` is the `marketing_consents` partial and its baseline.
 * No `permissions`: a buyer acts on their own consent, or holds a signed token.
 * No `web`: a host places each screen inside its own form or page, from that
 * screen's own subpath.
 */
export const consentManifest = {
  name: "@12-apps/consent",
  contract: 1,
  db: { partial: "prisma/consent.prisma", migrations: "prisma/migrations" },
  server: ["http"],
  observability: { namespace: "marketing-consent" },
} as const satisfies PackageManifest;
