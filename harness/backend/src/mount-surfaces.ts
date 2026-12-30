import type { Hono } from 'hono';
import type { PGlite } from '@electric-sql/pglite';

import type { Hosts } from './app';
import { CHAT_MOUNT_PATH } from './chat-host';
import { CONSENT_MOUNT_PATH } from './consent-host';
import { ROUTING_MOUNT_PATH } from './routing-host';
import { TENANT_NETWORK_MOUNT_PATH } from './tenant-network-host';
import { DISCOUNTS_MOUNT_PATH } from './discounts-host';
import { FISCAL_MOUNT_PATH } from './fiscal-host';
import { MARKETPLACE_MOUNT_PATH } from './marketplace-host';
import { MESSAGING_MOUNT_PATH } from './messaging-host';
import { SHIFT_MOUNT_PATH } from './shift-host';
import { RESEARCH_MOUNT_PATH, researchListingRoutes } from './research-host';
import { BILLING_MOUNT_PATH } from './billing-host';
import { EMAIL_PREVIEWS_MOUNT_PATH } from './email-host';
import { FEATURE_FLAGS_MOUNT_PATH } from './feature-flags-host';
import { LOCALE_MOUNT_PATH } from './i18n-host';
import { IMPERSONATION_PLATFORM_PATH, IMPERSONATION_TENANT_MOUNT } from './impersonation-host';
import { demoEntityRoutes } from './lifecycle-demo-crud';
import { observabilityHarnessRoutes, observabilityRoutes } from './observability-host';
import { HEALTH_MOUNT_PATH } from './health-host';
import { POSTAL_CODE_MOUNT_PATH } from './postal-code-host';
import { mountPaymentsControls, PAYMENTS_MOUNT_PATH } from './payments-host';
import { REALTIME_MOUNT_PATH } from './realtime-host';
import { savedReportDb } from './saved-report-db';
import { VIDEO_UPLOAD_MOUNT_PATH } from './video-upload-host';

/**
 * Every package's surface, in MOUNT ORDER — the half of `createHarnessBackend`
 * whose ordering is load-bearing (see the header).
 */
export function mountSurfaces(app: Hono, hosts: Hosts, pg: PGlite): void {
  mountTenantSurfaces(app, hosts, pg);
  mountAccountSurfaces(app, hosts);
}

/**
 * The package routers whose every path carries a literal prefix, mounted before
 * everything else so no broader tenant mount below can claim them first.
 */
function mountLiteralPackageRouters(app: Hono, hosts: Hosts): void {
  // @12-apps/marketplace (FUT-4762): its paths are under `/api`, and every one
  // of them carries a literal (`/webhooks/marketplace`,
  // `/admin/:tenantSlug/marketplace`). The webhook is unauthenticated by
  // design; the bridge asks no actor.
  app.route(MARKETPLACE_MOUNT_PATH, hosts.marketplace.router);
  // @12-apps/fiscal (FUT-2237) the same way: every path is a literal `/fiscal/…`.
  app.route(FISCAL_MOUNT_PATH, hosts.fiscal.router);
  // @12-apps/messaging (FUT-3734): the webhook pair, `/webhooks/messaging/:channel`,
  // one URL per channel for every tenant.
  app.route(MESSAGING_MOUNT_PATH, hosts.messaging.router);
}

/**
 * Everything under `/api/admin/:tenantSlug` — the store's own surfaces, in the
 * order the header's more-specific-first rule requires.
 */
function mountTenantSurfaces(app: Hono, hosts: Hosts, pg: PGlite): void {
  mountLiteralPackageRouters(app, hosts);

  // FIRST — before the host's `/catalog-items/:id` CRUD below. See the header:
  // reversing these two blocks is a red test, not a silent 404.
  app.route('/api/admin/:tenantSlug', hosts.lifecycle.router);

  // The host's OWN demo-entity CRUD (12-17) — the glue a real adopter has.
  const demo = demoEntityRoutes(hosts.lifecycle, pg);
  app.get('/api/admin/:tenantSlug/catalog-items', demo.list);
  app.post('/api/admin/:tenantSlug/catalog-items', demo.save);
  app.get('/api/admin/:tenantSlug/catalog-items/:id', demo.getOne);
  app.put('/api/admin/:tenantSlug/catalog-items/:id', demo.save);
  app.delete('/api/admin/:tenantSlug/catalog-items/:id', demo.remove);
  app.delete('/api/admin/:tenantSlug/demo-suppliers/:id', demo.removeSupplier);

  // BEFORE the broader `/api/admin/:tenantSlug` mounts below: this file's rule
  // is more-specific-first, and Hono resolves by registration order.
  app.route(IMPERSONATION_TENANT_MOUNT, hosts.impersonation.tenant);
  app.route(IMPERSONATION_PLATFORM_PATH, hosts.impersonation.platform);

  // @12-apps/feature-flags (FUT-884): user-level beta grants, the platform
  // operator's surface. Its own prefix, so it sits with the other platform
  // mounts and ahead of the broader `/api` routes below. The reset control is
  // the packaged journeys' way back to the seeded cohort.
  const featureFlags = hosts.featureFlags;
  app.route(FEATURE_FLAGS_MOUNT_PATH, featureFlags.router);
  app.route('/__harness/feature-flags', featureFlags.harnessRoutes);

  // The e-mail preview catalogue, on its own `/api/platform` prefix — it
  // is a platform-staff surface and carries no tenant slug, so it belongs with
  // the other platform mounts and ahead of the broader `/api/admin` routes
  // below. The reset control is how a suite registers a message AFTER the mount
  // was assembled, which is the only way to see the catalogue re-ask a source.
  const emailPreviews = hosts.emailPreviews;
  app.route(EMAIL_PREVIEWS_MOUNT_PATH, emailPreviews.router);
  app.route('/__harness/email-previews', emailPreviews.harnessRoutes);

  // The reader's own language, from `@12-apps/i18n`. Beside the probes rather
  // than instead of them: those prove how a REQUEST becomes a locale, this
  // proves the choice outlives the request that made it.
  const locale = hosts.locale;
  app.route(LOCALE_MOUNT_PATH, locale.router);
  app.route('/__harness/locale', locale.harnessRoutes);

  app.route('/api/admin/:tenantSlug', hosts.entitlements.router);
  app.route('/api/admin/:tenantSlug', hosts.reports.router);
  app.route('/api/admin/:tenantSlug', hosts.rbac.router);
  app.route('/api/admin/:tenantSlug', hosts.audit.router);
  app.route('/api/admin/:tenantSlug', hosts.onboarding.router);
  app.route(DISCOUNTS_MOUNT_PATH, hosts.discounts.router);
  app.route(SHIFT_MOUNT_PATH, hosts.shift.router);
  app.route(RESEARCH_MOUNT_PATH, hosts.research.router);
  // BESIDE the packaged router, on the same prefix and the same path: the
  // history grid's `GET /research` is the one route of the seventeen the
  // package deliberately does not declare (its query grammar and envelope come
  // from the host's own search machinery), while the START on that path IS the
  // package's. Sharing a path and splitting the verbs is the arrangement a real
  // adopter has, so the harness has it too.
  app.route(RESEARCH_MOUNT_PATH, researchListingRoutes(pg));
  // @12-apps/payments-backend's merchant-admin surface (the buyer half runs in
  // the frontend harness — see `payments-host.ts` for why that split is the
  // package's own).
  app.route(PAYMENTS_MOUNT_PATH, hosts.payments.router);
  mountPaymentsControls(app, pg);
  // @12-apps/chat: one thread per demo request. Its prefix ends in two
  // literals (`requests/…/chat`) that no mount above declares, so nothing
  // above can answer for it and its position among them is free.
  app.route(CHAT_MOUNT_PATH, hosts.chat.router);
  // @12-apps/routing: one route, `POST …/routing/route`, under a literal no
  // mount above declares.
  app.route(ROUTING_MOUNT_PATH, hosts.routing.router);
  // @12-apps/tenant: the network routes, `…/network/tree` and
  // `…/network/places/bulk`, under the store prefix; the `network` literal is
  // declared by no mount above.
  app.route(TENANT_NETWORK_MOUNT_PATH, hosts.tenantNetwork.router);

}

/**
 * Everything that is NOT a store's: the signed-in user's own surfaces, the two
 * that carry no tenant at all, and the three at the origin root.
 *
 * Split from the tenant half for the size gate, and along the seam this file
 * already documents — the `/api/admin/:tenantSlug` prefix ends here, and every
 * mount below is broader than every mount above, which is the same
 * more-specific-first order stated once more between the two halves.
 */
function mountAccountSurfaces(app: Hono, hosts: Hosts): void {
  // @12-apps/billing (FUT-340). TENANT-FREE like the notifications surface
  // below, and for a sharper reason: a card on file is a standing financial
  // commitment by the person who signed up, so it is scoped to the resolved
  // OWNER and never to a path segment a caller can choose. First of the two by
  // this file's more-specific-first rule — `/api/account/billing` is the
  // narrower prefix.
  app.route(BILLING_MOUNT_PATH, hosts.billing.router);
  // Self-scoped and TENANT-FREE (12-15): the account surface every signed-in
  // user has, wherever their stores are.
  app.route('/api/account', hosts.notifications.router);
  app.route('/__harness/notifications', hosts.notifications.harnessRoutes);
  // Mounted at the API root, not under the tenant prefix: the surface carries BOTH its
  // paths, and the account one takes no tenant slug at all. AFTER the notification
  // mount above, deliberately: `/api` is the broader prefix of the two, and this file's
  // header rule is that the more specific mount goes on first.
  app.route(REALTIME_MOUNT_PATH, hosts.realtime.events.router);
  // 12-18, also at the API root and for the same reason: consent is a fact about the
  // CALLER, so neither of its two paths carries a tenant slug.
  app.route('/api', hosts.appShell.router);
  // @12-apps/health (FUT-6335): /api/health and /api/version, both public.
  app.route(HEALTH_MOUNT_PATH, hosts.health.router);
  // @12-apps/postal-code (FUT-7333): /api/postal-code/:postalCode and /api/postal-code-search.
  app.route(POSTAL_CODE_MOUNT_PATH, hosts.postalCode.router);
  // @12-apps/consent: /api/shop/marketing-consents and /api/shop/marketing-unsubscribe.
  app.route(CONSENT_MOUNT_PATH, hosts.consent.router);
  // @12-apps/video-upload (FUT-7762): /api/uploads/video/**, beside storage's /api/uploads/image.
  app.route(VIDEO_UPLOAD_MOUNT_PATH, hosts.videoUpload.router);
  /**
   * @12-apps/auth (12-25). Three mounts, and the split between them is the
   * point:
   *
   *  - `/api/auth/**` is REAL Auth.js, served by `createApiAuth`'s handler —
   *    the session endpoint, the CSRF token and the credentials callback the
   *    packaged sign-in form posts to. Mounted with `app.all` over a `*` because
   *    it is one handler for a whole URL space rather than a router;
   *  - `/api/auth/email/**` is `emailAuthRouter`, mounted BEFORE it for this
   *    file's more-specific-first rule — Hono resolves by registration order,
   *    and the Auth.js catch-all would otherwise swallow every one of them and
   *    answer its own 404;
   *  - `/api/platform/auth-settings` is `emailAuthSettingsRouter`, and it is
   *    somewhere else entirely on purpose. Those two switches turn a sign-in
   *    method off for EVERYBODY, so they do not belong behind the same gate as
   *    "reset my password".
   */
  app.route('/api/auth/email', hosts.auth.emailRouter);
  app.all('/api/auth/*', (c) => hosts.auth.apiAuth.handler(c.req.raw));
  app.route('/api/platform/auth-settings', hosts.auth.settingsRouter);
  app.route('/__harness', hosts.auth.harnessRoutes);
  // The last three mount at the ROOT and have to — the header says why for each.
  // `/` is the broadest prefix here, so they go on LAST by the same
  // more-specific-first rule the `/api` mounts above follow.
  // @12-apps/observability-frontend's host half: the served DSN, and the ingest
  // a DSN pointed at this origin delivers to.
  //
  // The ingest path carries a `:projectId` segment, which LOOKS like the kind
  // of wildcard this file's more-specific-first rule exists for. It is not: the
  // route is POST-only and three segments ending in a literal `envelope`, and
  // no other mount here has that shape — measured, registering it FIRST changes
  // nothing. So its position is tidiness rather than a fix, and
  // `tests/observability-host.test.ts` asserts the property that actually
  // holds (it matches its own shape and nothing else) rather than an ordering
  // rule that would pass whatever the order was.
  app.route('/', observabilityRoutes());
  app.route('/__harness/observability', observabilityHarnessRoutes());

  app.route('/', hosts.storage.router);
  app.route('/', hosts.mcpOauth.router);
  app.route('/', hosts.pwa.router);
}
