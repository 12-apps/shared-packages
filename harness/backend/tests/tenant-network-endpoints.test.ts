/**
 * `@12-apps/tenant` network routes as a CONSUMER gets them: the published
 * server manifest, adopted through the wiring consumer and mounted on Hono by
 * a host with its own flag, its own grants, its own places table and its own
 * logger (`src/tenant-network-host.ts`, `src/tenant-network-db.ts`).
 *
 * What these assert is the half a package cannot test alone: that the
 * tarball's server entry answers a host's caller over a real SQL table, that
 * the check at a place holds against the host's grants (a grant on `north`
 * reaches its units and nothing beside it; a grant on both networks still
 * moves nothing between them), and that the refusals in front of it hold: no
 * caller, a closed flag, a caller without the permission.
 *
 * PGlite has ONE connection: the two "together" tests send both requests at
 * once, but their transactions run one after the other. They show the outcome
 * when two acts land back to back, not an interleaving on a server.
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

const BASE = '/api/admin/harness/network';

interface TreePlace {
  id: string;
  parentId: string | null;
  canManage: boolean;
  code: string | null;
}

function cookieOf(person: string | null): Record<string, string> {
  return person ? { cookie: `${TENANT_NETWORK_PERSON_COOKIE}=${person}` } : {};
}

function call(path: string, person: string | null, method = 'GET', body?: unknown): Promise<Response> {
  const json: Record<string, string> = body === undefined ? {} : { 'content-type': 'application/json' };
  return Promise.resolve(
    backend.app.request(`${BASE}${path}`, {
      method,
      headers: { ...json, ...cookieOf(person) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
  );
}

function readTree(person: string | null): Promise<Response> {
  return call('/tree', person);
}

function writeBulk(body: unknown, person: string | null): Promise<Response> {
  return call('/places/bulk', person, 'POST', body);
}

function remove(id: string, person: string): Promise<Response> {
  return call(`/places/${id}`, person, 'DELETE');
}

async function treeOf(person: string): Promise<TreePlace[]> {
  const response = await readTree(person);
  expect(response.status).toBe(200);
  const { data } = (await response.json()) as { data: { places: TreePlace[] } };
  return data.places;
}

async function parentOf(id: string): Promise<string | null | undefined> {
  return (await treeOf('two-networks')).find((place) => place.id === id)?.parentId;
}

it('answers the places below the caller grant, shallowest first, with whether the caller manages each', async () => {
  const response = await readTree('viewer');
  expect(response.status).toBe(200);
  const { data } = (await response.json()) as { data: { places: TreePlace[]; truncated: boolean } };
  expect(data.truncated).toBe(false);
  expect(data.places.map((place) => place.id)).toEqual([
    'net-a',
    'north',
    'south',
    'spare',
    'inner',
    'shop-1',
    'shop-2',
  ]);
  expect(data.places.every((place) => !place.canManage)).toBe(true);
  expect(data.places[0]).toEqual({
    id: 'net-a',
    parentId: null,
    kind: 'network',
    name: 'Place net-a',
    address: 'net-a.example',
    code: null,
    canManage: false,
  });
});

it('never answers a sibling, a place above the grant, or another network', async () => {
  expect((await treeOf('north-manager')).map((place) => [place.id, place.canManage])).toEqual([
    ['north', true],
    ['shop-1', true],
    ['shop-2', true],
  ]);
});

it('creates, renames, recodes and moves in one write', async () => {
  const response = await writeBulk(
    {
      rows: [
        { kind: 'unit', parentId: 'south', name: 'Shop new', address: 'new.example', code: 'B1' },
        { id: 'shop-2', name: 'Shop two', code: 'A2', parentId: 'spare' },
      ],
    },
    'owner',
  );
  expect(response.status).toBe(200);
  const { data } = (await response.json()) as {
    data: { validateOnly: boolean; results: { index: number; id: string; action: string }[] };
  };
  expect(data.validateOnly).toBe(false);
  expect(data.results).toEqual([
    { index: 0, id: expect.any(String), action: 'created' },
    { index: 1, id: 'shop-2', action: 'updated' },
  ]);
  const places = await treeOf('owner');
  expect(places.find((place) => place.id === data.results[0]?.id)).toMatchObject({ parentId: 'south', code: 'B1' });
  expect(places.find((place) => place.id === 'shop-2')).toMatchObject({ parentId: 'spare', code: 'A2' });
});

it('writes nothing when one row is refused, naming each refusal by row', async () => {
  const response = await writeBulk(
    {
      rows: [
        { id: 'shop-2', name: 'Renamed?' },
        { kind: 'unit', parentId: 'north', name: 'Dup', address: 'dup.example', code: 'a1' },
        { id: 'north', parentId: 'inner' },
        { id: 'south', parentId: 'north' },
      ],
    },
    'owner',
  );
  expect(response.status).toBe(422);
  expect(await response.json()).toEqual({
    error: 'invalid-rows',
    problems: [
      expect.objectContaining({ path: 'rows[1].code', code: 'code-taken' }),
      expect.objectContaining({ path: 'rows[3].parentId', code: 'cycle' }),
    ],
  });
  const places = await treeOf('owner');
  expect(places).toHaveLength(7);
  expect(places.find((place) => place.id === 'north')?.parentId).toBe('net-a');
  expect(places.find((place) => place.id === 'south')?.parentId).toBe('net-a');
});

it('plans on validateOnly and writes nothing', async () => {
  const response = await writeBulk(
    { rows: [{ kind: 'group', parentId: 'net-a', name: 'Plan', address: 'plan.example' }], validateOnly: true },
    'owner',
  );
  expect(response.status).toBe(200);
  expect(await treeOf('owner')).toHaveLength(7);
});

it('refuses with 403 a write outside the grant, a grant on north reaching neither south nor up', async () => {
  const response = await writeBulk(
    {
      rows: [
        { kind: 'unit', parentId: 'south', name: 'Out', address: 'out.example' },
        { id: 'net-a', name: 'Above' },
      ],
    },
    'north-manager',
  );
  expect(response.status).toBe(403);
  expect(await response.json()).toEqual({
    error: 'forbidden',
    problems: [
      expect.objectContaining({ path: 'rows[0].parentId', code: 'forbidden' }),
      expect.objectContaining({ path: 'rows[1].id', code: 'forbidden' }),
    ],
  });
});

it('refuses a move into another network even with a manage grant in both (N1)', async () => {
  const response = await writeBulk({ rows: [{ id: 'north', parentId: 'west' }] }, 'two-networks');
  expect(response.status).toBe(403);
  expect(await response.json()).toEqual({
    error: 'forbidden',
    problems: [expect.objectContaining({ path: 'rows[0].parentId', code: 'other-network' })],
  });
  expect(await parentOf('north')).toBe('net-a');
});

it('lands two crossing moves sent together as one move and one cycle refusal, never a loop', async () => {
  const [first, second] = await Promise.all([
    writeBulk({ rows: [{ id: 'north', parentId: 'inner' }] }, 'owner'),
    writeBulk({ rows: [{ id: 'south', parentId: 'north' }] }, 'owner'),
  ]);
  expect([first.status, second.status].sort()).toEqual([200, 422]);
  const refused = first.status === 422 ? first : second;
  expect(await refused.json()).toMatchObject({ problems: [{ path: 'rows[0].parentId', code: 'cycle' }] });
  const parents = [await parentOf('north'), await parentOf('south')];
  expect(parents.filter((parent) => parent === 'net-a')).toHaveLength(1);
});

it('lands two creates with one code under one parent, sent together, as one place and one refusal', async () => {
  const create = (address: string) =>
    writeBulk({ rows: [{ kind: 'unit', parentId: 'north', name: 'Twin', address, code: 'T1' }] }, 'owner');
  const [first, second] = await Promise.all([create('twin-1.example'), create('twin-2.example')]);
  expect([first.status, second.status].sort()).toEqual([200, 422]);
  const refused = first.status === 422 ? first : second;
  expect(await refused.json()).toMatchObject({ problems: [{ path: 'rows[0].code', code: 'code-taken' }] });
  expect((await treeOf('owner')).filter((place) => place.code === 'T1')).toHaveLength(1);
});

it('deletes an empty group, and asks before deleting a group that holds groups', async () => {
  const spare = await remove('spare', 'owner');
  expect(spare.status).toBe(200);
  expect(await spare.json()).toEqual({ data: { deleted: ['spare'] } });

  const south = await remove('south', 'owner');
  expect(south.status).toBe(409);
  expect(await south.json()).toMatchObject({
    error: 'conflict',
    problems: [{ path: 'id', code: 'confirm-required' }],
    ids: ['south', 'inner'],
  });
  expect((await remove('south?confirm=true', 'owner')).status).toBe(200);
  expect((await treeOf('owner')).map((place) => place.id)).toEqual(['net-a', 'north', 'shop-1', 'shop-2']);
});

it('refuses deleting a group with units (409), outside the grant (403) and an unknown place (404)', async () => {
  expect((await remove('north', 'owner')).status).toBe(409);
  expect((await remove('south', 'north-manager')).status).toBe(403);
  expect((await remove('ghost', 'owner')).status).toBe(404);
  expect(await treeOf('owner')).toHaveLength(7);
});

it('answers whether an address is free on the whole platform, a place keeping its own', async () => {
  const taken = await call('/address?parentId=north&address=shop-3.example', 'owner');
  expect(taken.status).toBe(200);
  expect(await taken.json()).toEqual({ data: { address: 'shop-3.example', free: false } });
  const own = await call('/address?parentId=north&address=shop-1.example&exceptId=shop-1', 'owner');
  expect(await own.json()).toEqual({ data: { address: 'shop-1.example', free: true } });
  expect((await call('/address?parentId=west&address=x.example', 'owner')).status).toBe(403);
});

it('refuses with 403 a caller without the permission the route asks', async () => {
  expect((await readTree('nobody')).status).toBe(403);
  const bulk = await writeBulk({ rows: [] }, 'viewer');
  expect(bulk.status).toBe(403);
  expect(await bulk.json()).toEqual({ error: 'forbidden' });
});

it('answers 404 on every route when the host closes the flag, before any permission', async () => {
  setTenantNetworkEnabled(false);
  const tree = await readTree('nobody');
  expect(tree.status).toBe(404);
  expect(await tree.json()).toEqual({ error: 'not-found' });
  expect((await writeBulk({ rows: [] }, 'owner')).status).toBe(404);
  expect((await remove('spare', 'owner')).status).toBe(404);
  expect((await call('/address?parentId=north&address=a.example', 'owner')).status).toBe(404);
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
