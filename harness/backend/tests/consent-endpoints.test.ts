/* eslint-disable test-flakiness/no-database-operations -- the row a route wrote
   IS the subject: this suite reads the package's own table back out of the
   PGlite its migration built. */
/**
 * `@12-apps/consent` from its packed tarball, on a real Postgres: a buyer grants
 * and revokes at one store, and a mail's link revokes with no session, through
 * the real Hono app and the generated Prisma client.
 */
import { signUnsubscribeToken } from '@12-apps/consent';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createHarnessBackend, type HarnessBackend } from '../src/app';
import {
  CONSENT_BUYER_COOKIE,
  CONSENT_IMPERSONATED_COOKIE,
  CONSENT_MOUNT_PATH,
  harnessUnsubscribeSigner,
} from '../src/consent-host';

let backend: HarnessBackend;

beforeAll(async () => {
  backend = await createHarnessBackend();
}, 120_000);

afterAll(async () => {
  await backend.close();
});

beforeEach(async () => {
  await backend.app.request('/__harness/reset', { method: 'POST' });
});

const BUYER = 'consent-buyer-1';
const SESSION = `${CONSENT_BUYER_COOKIE}=${BUYER}`;

function call(path: string, method = 'GET', body?: unknown, cookie = SESSION): Promise<Response> {
  return Promise.resolve(
    backend.app.request(`${CONSENT_MOUNT_PATH}${path}`, {
      method,
      headers: { cookie, 'content-type': 'application/json', 'user-agent': 'harness-browser' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
  );
}

const switchTo = (granted: boolean, tenantSlug = 'store-a') =>
  call('/marketing-consents', 'PUT', { tenantSlug, granted });

const token = (clientId = 'consent-store-a') =>
  signUnsubscribeToken(harnessUnsubscribeSigner, { userId: BUYER, clientId, channel: 'EMAIL' });

async function consents() {
  const { rows } = await backend.pg.query(
    `SELECT client_id, source, wording_version, revoked_at IS NULL AS active, revoked_source
       FROM marketing_consents WHERE user_id = $1 ORDER BY client_id`,
    [BUYER],
  );
  return rows;
}

async function audits() {
  const { rows } = await backend.pg.query(
    'SELECT client_id, action, source, wording_version, user_agent FROM harness_consent_audits ORDER BY id',
  );
  return rows;
}

describe('the account switch', () => {
  it('grants at one store, once, and leaves one audit row', async () => {
    const response = await switchTo(true);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { tenantSlug: 'store-a', granted: true } });
    await switchTo(true);

    expect(await consents()).toEqual([
      { client_id: 'consent-store-a', source: 'ACCOUNT', wording_version: 'harness-wording-1', active: true, revoked_source: null },
    ]);
    expect(await audits()).toEqual([
      { client_id: 'consent-store-a', action: 'GRANT', source: 'ACCOUNT', wording_version: 'harness-wording-1', user_agent: 'harness-browser' },
    ]);
    expect(await (await call('/marketing-consents')).json()).toEqual({
      data: [{ tenantSlug: 'store-a', storeName: 'Store A', granted: true }],
    });
  });

  it('revokes, and grants again on the same row', async () => {
    await switchTo(true);
    expect((await switchTo(false)).status).toBe(200);
    expect(await consents()).toEqual([
      { client_id: 'consent-store-a', source: 'ACCOUNT', wording_version: 'harness-wording-1', active: false, revoked_source: 'ACCOUNT' },
    ]);
    await switchTo(true);
    expect(await consents()).toEqual([
      { client_id: 'consent-store-a', source: 'ACCOUNT', wording_version: 'harness-wording-1', active: true, revoked_source: null },
    ]);
    expect((await audits()).map((row) => (row as { action: string }).action)).toEqual(['GRANT', 'REVOKE', 'GRANT']);
  });

  it.each([
    ['no session', () => call('/marketing-consents', 'PUT', { tenantSlug: 'store-a', granted: true }, ''), 401],
    ['a session acting as the buyer', () => call('/marketing-consents', 'PUT', { tenantSlug: 'store-a', granted: true }, `${SESSION}; ${CONSENT_IMPERSONATED_COOKIE}=1`), 403],
    ['a store nobody knows', () => switchTo(true, 'nowhere'), 404],
    ['a store that never asked', () => switchTo(true, 'store-quiet'), 409],
    ['a body with an unknown field', () => call('/marketing-consents', 'PUT', { tenantSlug: 'store-a', granted: true, userId: 'other' }), 422],
  ])('refuses %s and writes nothing', async (_case, act, status) => {
    expect((await act()).status).toBe(status);
    expect(await consents()).toEqual([]);
    expect(await audits()).toEqual([]);
  });
});

describe('the unsubscribe link', () => {
  it('names the store on a read, and revokes only that store on the tap, with no session', async () => {
    await switchTo(true);
    await switchTo(true, 'store-b');

    const read = await call(`/marketing-unsubscribe?token=${token()}`, 'GET', undefined, '');
    expect(await read.json()).toEqual({ data: { valid: true, storeName: 'Store A' } });
    expect((await consents()).map((row) => (row as { active: boolean }).active)).toEqual([true, true]);

    const tap = await call('/marketing-unsubscribe', 'POST', { token: token() }, '');
    expect(tap.status).toBe(200);
    expect(await consents()).toMatchObject([
      { client_id: 'consent-store-a', active: false, revoked_source: 'UNSUBSCRIBE_LINK' },
      { client_id: 'consent-store-b', active: true, revoked_source: null },
    ]);
  });

  it('takes a mail client one-click', async () => {
    await switchTo(true);
    const response = await backend.app.request(`${CONSENT_MOUNT_PATH}/marketing-unsubscribe?token=${token()}`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: 'List-Unsubscribe=One-Click',
    });
    expect(response.status).toBe(200);
    expect(await consents()).toMatchObject([{ active: false, revoked_source: 'LIST_UNSUBSCRIBE' }]);
  });

  it.each([
    ['a tampered token', () => ({ token: `${token()}x` })],
    ['a token for another store than the one named', () => ({ token: token(), clientId: 'consent-store-b' })],
  ])('refuses %s and revokes nothing', async (_case, body) => {
    await switchTo(true);
    expect((await call('/marketing-unsubscribe', 'POST', body(), '')).status).toBe(400);
    expect(await consents()).toMatchObject([{ active: true }]);
  });
});
