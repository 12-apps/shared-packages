/**
 * `@12-apps/tenant` network routes as a CONSUMER gets them: the published
 * server manifest, adopted through the wiring consumer and mounted on Hono by
 * a host with its own flag, its own permission check and its own logger
 * (`src/tenant-network-host.ts`).
 *
 * The routes are a skeleton (FUT-8345). What these assert is the half a
 * package cannot test alone: that the tarball's server entry answers a host's
 * caller, and that the refusals in front of it hold — no caller, a closed flag,
 * a caller without the permission.
 */
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

import { createHarnessBackend, type HarnessBackend } from '../src/app';
import { setTenantNetworkEnabled, TENANT_NETWORK_PERSON_COOKIE } from '../src/tenant-network-host';

let backend: HarnessBackend;

beforeAll(async () => {
  backend = await createHarnessBackend();
}, 120_000);

afterAll(async () => {
  await backend.close();
});

beforeEach(async () => {
  const reset = await backend.app.request('/__harness/reset', { method: 'POST' });
  expect(reset.status).toBe(204);
});

const TREE = '/api/admin/harness/tenant/network/tree';
const BULK = '/api/admin/harness/tenant/network/places/bulk';

function cookieOf(person: string | null): Record<string, string> {
  return person ? { cookie: `${TENANT_NETWORK_PERSON_COOKIE}=${person}` } : {};
}

function readTree(person: string | null): Promise<Response> {
  return Promise.resolve(backend.app.request(TREE, { headers: cookieOf(person) }));
}

function writeBulk(body: unknown, person: string | null): Promise<Response> {
  return Promise.resolve(
    backend.app.request(BULK, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...cookieOf(person) },
      body: JSON.stringify(body),
    }),
  );
}

it('answers the empty tree to a caller who reads the network', async () => {
  const response = await readTree('viewer');
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ data: { places: [] } });
});

it('answers the bulk write with no results, echoing validateOnly', async () => {
  const response = await writeBulk({ rows: [], validateOnly: true }, 'owner');
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ data: { validateOnly: true, results: [] } });
});

it('refuses a bulk body without rows with 422 and the path', async () => {
  const response = await writeBulk({}, 'owner');
  expect(response.status).toBe(422);
  expect(await response.json()).toEqual({ error: 'invalid-body', problems: [{ path: 'rows' }] });
});

it('refuses with 403 a caller without the permission the route asks', async () => {
  expect((await readTree('nobody')).status).toBe(403);
  const bulk = await writeBulk({ rows: [] }, 'viewer');
  expect(bulk.status).toBe(403);
  expect(await bulk.json()).toEqual({ error: 'forbidden' });
});

it('answers 404 on both routes when the host closes the flag, before any permission', async () => {
  setTenantNetworkEnabled(false);
  const tree = await readTree('nobody');
  expect(tree.status).toBe(404);
  expect(await tree.json()).toEqual({ error: 'not-found' });
  expect((await writeBulk({ rows: [] }, 'owner')).status).toBe(404);
});

it('refuses with 401 a request with no caller', async () => {
  expect((await readTree(null)).status).toBe(401);
  expect((await writeBulk({ rows: [] }, null)).status).toBe(401);
});

it('lists @12-apps/tenant in the host report', () => {
  expect(backend.hosts.tenantNetwork.report.packages).toEqual(
    expect.arrayContaining([expect.objectContaining({ packageName: '@12-apps/tenant' })]),
  );
});
