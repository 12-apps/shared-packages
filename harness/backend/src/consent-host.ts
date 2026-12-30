/**
 * The `@12-apps/consent` adoption, through the wiring consumer: a buyer's list
 * and switch, the sign-up tick, and the unsubscribe link of a mail.
 *
 * What is the HOST's, and all that is here: who is calling (a cookie standing in
 * for a session), the secrets with their labels, the copy, the stores, the
 * records on this database (`consent-db.ts`), and the guard the package asks of
 * every adapter: the actor of a public route, and each input parsed with the
 * package's own schemas before its handler runs.
 */
import {
  accountConsentBody,
  grantMarketingConsent,
  listAccountConsents,
  oneClickToken,
  revokeMarketingConsent,
  signupTickBody,
  unsubscribeOneClickBody,
  unsubscribePageBody,
  unsubscribeQuery,
  type ConsentApiConfig,
  type ConsentBuyer,
} from '@12-apps/consent';
import { consentManifest } from '@12-apps/consent/manifest';
import { consentServerManifest } from '@12-apps/consent/manifest/server';
import { createTokenSigner } from '@12-apps/consent/token';
import type { MountedRoute, WireRequest } from '@12-apps/wiring';
import { createWiringHost } from '@12-apps/wiring/consumer';
import type { Context } from 'hono';
import { getCookie } from 'hono/cookie';

import { CONSENT_STORES, consentReadPorts, consentStoreById, consentWritePorts } from './consent-db';
import type { HarnessPrismaClient } from './prisma';
import { harnessLoggerFor, honoRouterFor } from './wire-hono';

/** Where `mount-surfaces.ts` hangs the routes. */
export const CONSENT_MOUNT_PATH = '/api/shop';

/** The cookie this host resolves the buyer from: its stand-in for a session. */
export const CONSENT_BUYER_COOKIE = 'harness_consent_buyer';
/** Set beside it, the session is somebody else acting as that buyer. */
export const CONSENT_IMPERSONATED_COOKIE = 'harness_consent_impersonated';

/** The signer of the links in this host's mails. */
export const harnessUnsubscribeSigner = createTokenSigner({
  secret: () => 'harness-consent-secret-not-real',
  label: 'harness:marketing-unsubscribe:v1',
});

const signupTickSigner = createTokenSigner({
  secret: () => 'harness-consent-secret-not-real',
  label: 'harness:marketing-signup:v1',
});

const userAgentOf = (request: Request | undefined): string | null => request?.headers.get('user-agent') ?? null;

function buyerOf(c: Context): ConsentBuyer | null {
  const userId = getCookie(c, CONSENT_BUYER_COOKIE);
  if (!userId) return null;
  return { userId, personal: !getCookie(c, CONSENT_IMPERSONATED_COOKIE), userAgent: userAgentOf(c.req.raw) };
}

/** The page's JSON, or the form a mail client posts for a one-click unsubscribe. */
async function unsubscribeBody(request: WireRequest<unknown>): Promise<{ token: string; oneClick: boolean } | null> {
  const token = request.request ? await oneClickToken(request.request) : undefined;
  const parsed = token === undefined ? unsubscribePageBody.safeParse(request.body) : unsubscribeOneClickBody.safeParse({ token });
  return parsed.success ? { token: parsed.data.token, oneClick: token !== undefined } : null;
}

/** The input a route's handler is given, or null when the package's schema refuses it. */
async function inputOf(route: string, request: WireRequest<unknown>): Promise<Partial<WireRequest<unknown>> | null> {
  switch (route) {
    case 'PUT /marketing-consents':
    case 'PUT /marketing-consents/signup': {
      const schema = route.endsWith('/signup') ? signupTickBody : accountConsentBody;
      const parsed = schema.safeParse(request.body);
      return parsed.success ? { body: parsed.data } : null;
    }
    case 'GET /marketing-unsubscribe': {
      const parsed = unsubscribeQuery.safeParse(request.query);
      return parsed.success ? { query: parsed.data } : null;
    }
    case 'POST /marketing-unsubscribe': {
      const body = await unsubscribeBody(request);
      return body ? { body } : null;
    }
    default:
      return {};
  }
}

/** The same route behind this host's guard: its input parsed, and a visitor where no session is asked. */
function guarded(mounted: MountedRoute): MountedRoute {
  const { route } = mounted;
  return {
    ...mounted,
    route: {
      ...route,
      handle: async (request: WireRequest<never>) => {
        const input = await inputOf(`${route.method} ${route.path}`, request);
        if (!input) return { status: 422, body: { error: 'Invalid input.' } };
        const actor = request.actor ?? { userAgent: userAgentOf(request.request) };
        return route.handle({ ...request, ...input, actor: actor as never });
      },
    },
  };
}

function consentConfig(prisma: HarnessPrismaClient): ConsentApiConfig {
  const writes = consentWritePorts(prisma);
  const reads = consentReadPorts(prisma);
  return {
    records: {
      list: (userId) => listAccountConsents(reads, userId),
      grant: (act) => grantMarketingConsent(writes, act),
      revoke: (act) => revokeMarketingConsent(writes, act),
    },
    stores: {
      bySlug: (slug) => {
        const store = CONSENT_STORES.find((candidate) => candidate.slug === slug);
        return Promise.resolve(store ? { id: store.id, slug: store.slug, gone: null } : null);
      },
      nameOf: (id) => Promise.resolve(consentStoreById(id)?.name ?? null),
      gateOn: reads.gateOn,
    },
    signers: { signupTick: signupTickSigner, unsubscribe: harnessUnsubscribeSigner },
    secureCookie: () => false,
    copy: () => ({
      impersonated: 'Only the buyer can change this.',
      consentNotAsked: 'This store does not send news.',
      badToken: 'This link is not valid.',
    }),
  };
}

export function consentHost(prisma: HarnessPrismaClient) {
  const host = createWiringHost({
    name: 'harness-backend',
    kind: 'server',
    ports: { loggerFor: harnessLoggerFor },
  });
  host.adoptServer({
    manifest: consentManifest,
    server: consentServerManifest,
    bindings: { http: { mountPath: CONSENT_MOUNT_PATH, config: consentConfig(prisma) } },
  });
  const wired = host.assemble();
  return {
    router: honoRouterFor(wired.routes.map(guarded), buyerOf),
    report: wired.report,
    routes: wired.routes,
  };
}
