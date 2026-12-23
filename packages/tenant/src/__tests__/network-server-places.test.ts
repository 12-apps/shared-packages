/**
 * The network routes over the host's places (FUT-8347): the permission is
 * checked AT A PLACE (ADR 0117). A grant covers its place and everything
 * below it; a grant on a sibling or on a place below never reaches up or
 * across, and a grant in one network never reaches into another. Each route
 * runs against the in-memory host with real transaction semantics, so "nothing
 * was written" is read from the committed rows, not assumed.
 */
import type { WireRequest, WireResponse, WireRoute } from '@12-apps/wiring';
import { describe, expect, it, vi } from 'vitest';

import {
  TENANT_NETWORK_MANAGE,
  TENANT_NETWORK_READ,
  createApiTenantNetwork,
  type TenantNetworkGrant,
  type TenantNetworkServerConfig,
  type TenantPlace,
} from '../network';
import { TenantConfigError } from '../validate';
import { type FakeTx, memoryHost, network, place } from './network-fixtures';

interface Actor {
  grants: TenantNetworkGrant[];
}

const BOTH = [TENANT_NETWORK_READ, TENANT_NETWORK_MANAGE];
const at = (placeId: string, permissions: string[] = BOTH): TenantNetworkGrant => ({ placeId, permissions });
const actor = (...grants: TenantNetworkGrant[]): Actor => ({ grants });

/** A second network, so a move across networks has somewhere to go. */
function otherNetwork(): TenantPlace[] {
  const net2 = place('net2', 'network', null);
  const west = place('west', 'group', net2);
  return [net2, west, place('shop3', 'unit', west)];
}

function setup(
  overrides: Partial<TenantNetworkServerConfig<Actor, FakeTx>> = {},
  rows = [...network(), ...otherNetwork()],
) {
  const fake = memoryHost(rows);
  const error = vi.fn();
  const access = vi.fn((caller: Actor) => caller.grants);
  const config: TenantNetworkServerConfig<Actor, FakeTx> = {
    isEnabled: () => true,
    access,
    places: fake.port,
    transaction: (work) => fake.inTx(work),
    logger: { error },
    ...overrides,
  };
  const { routes } = createApiTenantNetwork(config);
  const route = (method: string, path: string): WireRoute<Actor> => {
    const found = routes.find((r) => r.method === method && r.path === path);
    if (!found) throw new Error(`no ${method} ${path}`);
    return found;
  };
  const call = (
    method: string,
    path: string,
    caller: Actor,
    parts: Partial<Pick<WireRequest<Actor>, 'body' | 'params' | 'query'>> = {},
  ): Promise<WireResponse> =>
    route(method, path).handle({
      actor: caller,
      params: {},
      query: {},
      ...parts,
    });
  return { ...fake, routes, access, error, call };
}

const tree = (s: ReturnType<typeof setup>, caller: Actor) => s.call('GET', '/network/tree', caller);
const bulk = (s: ReturnType<typeof setup>, caller: Actor, body: unknown) =>
  s.call('POST', '/network/places/bulk', caller, { body });
const remove = (s: ReturnType<typeof setup>, caller: Actor, id: string, confirm = false) =>
  s.call('DELETE', '/network/places/:id', caller, {
    params: { id },
    query: confirm ? { confirm: 'true' } : {},
  });
const address = (s: ReturnType<typeof setup>, caller: Actor, query: Record<string, string>) =>
  s.call('GET', '/network/address', caller, { query });

function idsOf(answer: WireResponse): string[] {
  return (answer.body as { data: { places: { id: string }[] } }).data.places.map((p) => p.id);
}

describe('the routes and the check before any read', () => {
  it('declares the four routes with their permissions', () => {
    expect(setup().routes.map((r) => [r.method, r.path, r.permission])).toEqual([
      ['GET', '/network/tree', TENANT_NETWORK_READ],
      ['POST', '/network/places/bulk', TENANT_NETWORK_MANAGE],
      ['DELETE', '/network/places/:id', TENANT_NETWORK_MANAGE],
      ['GET', '/network/address', TENANT_NETWORK_MANAGE],
    ]);
  });

  it('reads the caller access once per request, after the flag', async () => {
    const s = setup();
    await tree(s, actor(at('net')));
    expect(s.access).toHaveBeenCalledTimes(1);
    const off = setup({ isEnabled: () => false });
    await expect(tree(off, actor(at('net')))).resolves.toEqual({
      status: 404,
      body: { error: 'not-found' },
    });
    expect(off.access).not.toHaveBeenCalled();
  });

  it('refuses a caller holding the route permission nowhere with 403, before any port read', async () => {
    const s = setup();
    const reader = actor(at('net', [TENANT_NETWORK_READ]));
    await expect(bulk(s, reader, { rows: [{ id: 'north', name: 'X' }] })).resolves.toEqual({
      status: 403,
      body: { error: 'forbidden' },
    });
    await expect(remove(s, reader, 'empty')).resolves.toMatchObject({
      status: 403,
    });
    await expect(tree(s, actor())).resolves.toMatchObject({ status: 403 });
    expect(s.calls).toEqual([]);
  });

  it('answers a malformed access list as a logged 500', async () => {
    const s = setup({
      access: () => [{ placeId: '/net/', permissions: BOTH }],
    });
    await expect(tree(s, actor())).resolves.toEqual({
      status: 500,
      body: { error: 'internal' },
    });
    expect(s.error).toHaveBeenCalledWith('tenant: GET /network/tree failed', expect.any(Error));
  });

  it('answers a failing port as a logged 500', async () => {
    const s = setup();
    const boom = new Error('db down');
    s.port.placesBelow = () => Promise.reject(boom);
    await expect(tree(s, actor(at('net')))).resolves.toEqual({
      status: 500,
      body: { error: 'internal' },
    });
    expect(s.error).toHaveBeenCalledWith('tenant: GET /network/tree failed', boom);
  });
});

describe('GET /network/tree', () => {
  it('answers every place below a grant, shallowest first, with whether the caller manages it', async () => {
    const s = setup();
    const answer = await tree(s, actor(at('net', [TENANT_NETWORK_READ]), at('north', [TENANT_NETWORK_MANAGE])));
    expect(answer.status).toBe(200);
    expect(idsOf(answer)).toEqual(['net', 'empty', 'north', 'south', 'inner', 'shop1', 'shop2', 'deep']);
    const body = answer.body as {
      data: { places: Record<string, unknown>[]; truncated: boolean };
    };
    expect(body.data.truncated).toBe(false);
    expect(body.data.places.find((p) => p.id === 'shop1')).toEqual({
      id: 'shop1',
      parentId: 'north',
      kind: 'unit',
      name: 'Name shop1',
      address: 'shop-one',
      code: 'A1',
      canManage: true,
    });
    expect(body.data.places.find((p) => p.id === 'south')?.canManage).toBe(false);
  });

  it('never answers a sibling, a place above the grant, or another network', async () => {
    const s = setup();
    expect(idsOf(await tree(s, actor(at('north'))))).toEqual(['north', 'shop1', 'shop2']);
    expect(idsOf(await tree(s, actor(at('shop1'))))).toEqual(['shop1']);
  });

  it('merges overlapping grants without repeats and skips a grant on a place that is gone', async () => {
    const s = setup();
    expect(idsOf(await tree(s, actor(at('north'), at('shop1'), at('ghost'), at('west'))))).toEqual([
      'north',
      'west',
      'shop1',
      'shop2',
      'shop3',
    ]);
  });

  it('caps a 600-place network at 500, connected, and says it was cut', async () => {
    const net = place('big', 'network', null);
    const groups = Array.from({ length: 20 }, (_, g) => place(`g${String(g).padStart(2, '0')}`, 'group', net));
    const units = groups.flatMap((group) =>
      Array.from({ length: 30 }, (_, u) => place(`${group.id}u${String(u).padStart(2, '0')}`, 'unit', group)),
    );
    const s = setup({}, [net, ...groups, ...units]);
    expect(units.length + groups.length + 1).toBeGreaterThan(600);
    const answer = await tree(s, actor(at('big')));
    const body = answer.body as {
      data: {
        places: { id: string; parentId: string | null }[];
        truncated: boolean;
      };
    };
    expect(body.data.places).toHaveLength(500);
    expect(body.data.truncated).toBe(true);
    const answered = new Set(body.data.places.map((p) => p.id));
    expect(body.data.places.every((p) => p.parentId === null || answered.has(p.parentId))).toBe(true);
    expect(s.calls.filter((c) => c === 'placesBelow')).toHaveLength(1);
  });

  it('takes the host cap', async () => {
    const s = setup({ treeLimit: 3 });
    const answer = await tree(s, actor(at('net')));
    expect(idsOf(answer)).toEqual(['net', 'empty', 'north']);
    expect((answer.body as { data: { truncated: boolean } }).data.truncated).toBe(true);
  });
});

describe('POST /network/places/bulk: access at the place', () => {
  it('creates below a place the caller manages, the grant being on an ancestor', async () => {
    const afterCreate = vi.fn();
    const s = setup({ hooks: { afterCreate } });
    const answer = await bulk(s, actor(at('net')), {
      rows: [
        {
          kind: 'unit',
          parentId: 'north',
          name: 'Shop 4',
          address: 'shop-four',
          code: 'A4',
        },
      ],
    });
    expect(answer).toEqual({
      status: 200,
      body: {
        data: {
          validateOnly: false,
          results: [{ index: 0, id: 'new1', action: 'created' }],
        },
      },
    });
    expect(s.rows().get('new1')).toMatchObject({
      parentId: 'north',
      path: '/net/north/new1/',
      code: 'A4',
    });
    expect(afterCreate).toHaveBeenCalledTimes(1);
  });

  it('refuses a create below a sibling of the grant, and writes nothing', async () => {
    const s = setup();
    const answer = await bulk(s, actor(at('north')), {
      rows: [{ kind: 'group', parentId: 'south', name: 'X', address: 'x' }],
    });
    expect(answer).toEqual({
      status: 403,
      body: {
        error: 'forbidden',
        problems: [
          expect.objectContaining({
            path: 'rows[0].parentId',
            code: 'forbidden',
          }),
        ],
      },
    });
    expect(s.rows().size).toBe(11);
  });

  it('refuses a patch on a place above the grant (a grant on a descendant never reaches up)', async () => {
    const s = setup();
    const answer = await bulk(s, actor(at('shop1')), {
      rows: [{ id: 'north', name: 'Renamed' }],
    });
    expect(answer).toMatchObject({
      status: 403,
      body: { problems: [{ path: 'rows[0].id', code: 'forbidden' }] },
    });
    expect(s.rows().get('north')?.name).toBe('Name north');
  });

  it('renames, recodes and moves a place within the grant, in that order', async () => {
    const s = setup();
    const answer = await bulk(s, actor(at('net')), {
      rows: [{ id: 'shop2', name: ' Shop Two ', code: 'B2', parentId: 'inner' }],
    });
    expect(answer).toMatchObject({
      status: 200,
      body: {
        data: { results: [{ index: 0, id: 'shop2', action: 'updated' }] },
      },
    });
    expect(s.rows().get('shop2')).toMatchObject({
      name: 'Shop Two',
      code: 'B2',
      parentId: 'inner',
      path: '/net/south/inner/shop2/',
    });
    expect(s.calls.filter((c) => ['renamePlace', 'setPlaceCode', 'moveSubtree'].includes(c))).toEqual([
      'renamePlace',
      'setPlaceCode',
      'moveSubtree',
    ]);
  });

  it('answers unchanged for a row that changes nothing, writing nothing', async () => {
    const s = setup();
    const answer = await bulk(s, actor(at('north')), {
      rows: [{ id: 'shop1', name: 'Name shop1', code: ' A1 ', parentId: 'north' }],
    });
    expect(answer).toMatchObject({
      status: 200,
      body: { data: { results: [{ action: 'unchanged' }] } },
    });
    expect(s.calls).not.toContain('renamePlace');
    expect(s.calls).not.toContain('setPlaceCode');
  });

  it('refuses a move to a destination the caller does not manage', async () => {
    const s = setup();
    const answer = await bulk(s, actor(at('north')), {
      rows: [{ id: 'shop1', parentId: 'south' }],
    });
    expect(answer).toMatchObject({
      status: 403,
      body: { problems: [{ path: 'rows[0].parentId', code: 'forbidden' }] },
    });
    expect(s.rows().get('shop1')?.parentId).toBe('north');
  });

  it('refuses a move into another network, even with a manage grant in both (N1)', async () => {
    const s = setup();
    const answer = await bulk(s, actor(at('net'), at('net2')), {
      rows: [{ id: 'shop1', parentId: 'west' }],
    });
    expect(answer).toMatchObject({
      status: 403,
      body: {
        error: 'forbidden',
        problems: [{ path: 'rows[0].parentId', code: 'other-network' }],
      },
    });
    expect(s.rows().get('shop1')?.path).toBe('/net/north/shop1/');
    expect(s.calls).not.toContain('moveSubtree');
  });

  it('refuses a move out of the network to no parent', async () => {
    const s = setup();
    const answer = await bulk(s, actor(at('net')), {
      rows: [{ id: 'north', parentId: null }],
    });
    expect(answer).toMatchObject({
      status: 422,
      body: { problems: [{ path: 'rows[0].parentId', code: 'kind' }] },
    });
  });
});

describe('POST /network/places/bulk: a write that loses a unique race', () => {
  /** A rival committed after this act's checks: the write throws, as a unique index would. */
  function rivalWins(s: ReturnType<typeof setup>, rival: TenantPlace, tx: FakeTx): never {
    s.rows().set(rival.id, rival);
    tx.rows.set(rival.id, { ...rival }); // READ COMMITTED: the next statement on tx sees it
    throw new Error('duplicate key value violates unique constraint');
  }
  const north = () => place('north', 'group', place('net', 'network', null), { code: 'N1' });

  it('answers a create that lost the code as code-taken on its row, not a 500', async () => {
    const s = setup();
    s.port.createPlace = async (_draft, tx) => rivalWins(s, place('rival', 'unit', north(), { code: 'Z9' }), tx);
    const lostCode = await bulk(s, actor(at('net')), {
      rows: [{ kind: 'unit', parentId: 'north', name: 'New', address: 'new-addr', code: 'z9' }],
    });
    expect(lostCode).toEqual({
      status: 422,
      body: {
        error: 'invalid-rows',
        problems: [expect.objectContaining({ path: 'rows[0].code', code: 'code-taken' })],
      },
    });
    expect(s.error).not.toHaveBeenCalled();
  });

  it('answers a create that lost the address as address-taken on its row', async () => {
    const s = setup();
    s.port.createPlace = async (_draft, tx) =>
      rivalWins(s, place('rival', 'unit', north(), { address: 'new-addr' }), tx);
    const lostAddress = await bulk(s, actor(at('net')), {
      rows: [{ kind: 'unit', parentId: 'north', name: 'New', address: 'new-addr' }],
    });
    expect(lostAddress).toMatchObject({
      status: 422,
      body: { problems: [expect.objectContaining({ path: 'rows[0].address', code: 'address-taken' })] },
    });
  });

  it('answers a recode that lost the code as code-taken on its row', async () => {
    const s = setup();
    s.port.setPlaceCode = async (_id, _code, tx) => rivalWins(s, place('rival', 'unit', north(), { code: 'Q7' }), tx);
    const lostRecode = await bulk(s, actor(at('net')), { rows: [{ id: 'shop2', code: 'q7' }] });
    expect(lostRecode).toMatchObject({
      status: 422,
      body: { problems: [expect.objectContaining({ path: 'rows[0].code', code: 'code-taken' })] },
    });
  });

  it('keeps a failed write a logged 500 when an earlier row of the act freed the code (a swap)', async () => {
    const s = setup();
    const setPlaceCode = s.port.setPlaceCode;
    const lost = new Error('connection lost');
    s.port.setPlaceCode = async (id, code, tx) => {
      if (id === 'shop2') throw lost;
      return setPlaceCode(id, code, tx);
    };
    const swap = await bulk(s, actor(at('net')), {
      rows: [
        { id: 'shop1', code: null },
        { id: 'shop2', code: 'A1' },
      ],
    });
    expect(swap).toEqual({ status: 500, body: { error: 'internal' } });
    expect(s.error).toHaveBeenCalledWith('tenant: POST /network/places/bulk failed', lost);
    expect(s.rows().get('shop1')?.code).toBe('A1');
  });

  it('keeps a failed create a logged 500 when an earlier row moved the code holder out', async () => {
    const s = setup();
    const lost = new Error('connection lost');
    s.port.createPlace = () => Promise.reject(lost);
    const movedOut = await bulk(s, actor(at('net')), {
      rows: [
        { id: 'shop1', parentId: 'empty' },
        { kind: 'unit', parentId: 'north', name: 'X', address: 'x', code: 'A1' },
      ],
    });
    expect(movedOut).toEqual({ status: 500, body: { error: 'internal' } });
    expect(s.error).toHaveBeenCalledWith('tenant: POST /network/places/bulk failed', lost);
  });

  it('lands the same swap when nothing fails', async () => {
    const s = setup();
    const swapped = await bulk(s, actor(at('net')), {
      rows: [
        { id: 'shop1', code: null },
        { id: 'shop2', code: 'A1' },
      ],
    });
    expect(swapped.status).toBe(200);
    expect(s.rows().get('shop2')?.code).toBe('A1');
  });

  it('still answers a failed write with nothing taken as a logged 500', async () => {
    const s = setup();
    const down = new Error('connection lost');
    s.port.createPlace = () => Promise.reject(down);
    const failedWrite = await bulk(s, actor(at('net')), {
      rows: [{ kind: 'unit', parentId: 'north', name: 'New', address: 'new-addr', code: 'z9' }],
    });
    expect(failedWrite).toEqual({ status: 500, body: { error: 'internal' } });
    expect(s.error).toHaveBeenCalledWith('tenant: POST /network/places/bulk failed', down);
  });
});

describe('POST /network/places/bulk: all or nothing', () => {
  it('rolls every row back when one is refused, and names each refusal by row', async () => {
    const s = setup();
    const answer = await bulk(s, actor(at('net')), {
      rows: [
        { id: 'empty', name: 'Kept?' },
        {
          kind: 'unit',
          parentId: 'north',
          name: 'Dup',
          address: 'dup',
          code: 'a1',
        },
        { id: 'south', parentId: 'deep' },
        { id: 'ghost', name: 'X' },
      ],
    });
    expect(answer).toEqual({
      status: 422,
      body: {
        error: 'invalid-rows',
        problems: [
          expect.objectContaining({ path: 'rows[1].code', code: 'code-taken' }),
          expect.objectContaining({ path: 'rows[2].parentId', code: 'cycle' }),
          expect.objectContaining({
            path: 'rows[3].id',
            code: 'unknown-place',
          }),
        ],
      },
    });
    expect(s.rows().get('empty')?.name).toBe('Name empty');
  });

  it('answers 403 when any refusal is about access, carrying every problem', async () => {
    const s = setup();
    const answer = await bulk(s, actor(at('north')), {
      rows: [
        { id: 'shop1', name: '' },
        { id: 'south', name: 'X' },
      ],
    });
    expect(answer).toMatchObject({
      status: 403,
      body: {
        problems: [
          { path: 'rows[0].name', code: 'invalid' },
          { path: 'rows[1].id', code: 'forbidden' },
        ],
      },
    });
  });

  it('plans on validateOnly and writes nothing', async () => {
    const s = setup();
    const answer = await bulk(s, actor(at('net')), {
      validateOnly: true,
      rows: [
        { kind: 'group', parentId: 'net', name: 'East', address: 'east' },
        { id: 'north', name: 'North' },
      ],
    });
    expect(answer).toEqual({
      status: 200,
      body: {
        data: {
          validateOnly: true,
          results: [
            { index: 0, id: 'new1', action: 'created' },
            { index: 1, id: 'north', action: 'updated' },
          ],
        },
      },
    });
    expect(s.rows().size).toBe(11);
    expect(s.rows().get('north')?.name).toBe('Name north');
  });

  it('refuses a network row, an unknown key, a field a patch cannot change and more than 100 rows, before any read', async () => {
    const s = setup();
    await expect(
      bulk(s, actor(at('net')), {
        rows: [
          {
            kind: 'group',
            parentId: 'net',
            name: 'X',
            address: 'x',
            colour: 'red',
          },
          { id: 'north', address: 'y' },
          'row',
        ],
      }),
    ).resolves.toEqual({
      status: 422,
      body: {
        error: 'invalid-body',
        problems: [
          expect.objectContaining({ path: 'rows[0].colour' }),
          expect.objectContaining({ path: 'rows[1].address' }),
          expect.objectContaining({ path: 'rows[2]' }),
        ],
      },
    });
    const many = Array.from({ length: 101 }, () => ({
      id: 'north',
      name: 'X',
    }));
    await expect(bulk(s, actor(at('net')), { rows: many })).resolves.toMatchObject({
      status: 422,
      body: { problems: [{ path: 'rows', code: 'invalid' }] },
    });
    expect(s.calls).toEqual([]);
    await expect(
      bulk(s, actor(at('net')), {
        rows: [{ kind: 'network', parentId: 'net', name: 'X', address: 'x' }],
      }),
    ).resolves.toMatchObject({
      status: 422,
      body: { problems: [{ path: 'rows[0].kind', code: 'kind' }] },
    });
  });
});

describe('DELETE /network/places/:id', () => {
  it('deletes an empty group the caller manages', async () => {
    const s = setup();
    await expect(remove(s, actor(at('net')), 'empty')).resolves.toEqual({
      status: 200,
      body: { data: { deleted: ['empty'] } },
    });
    expect(s.rows().has('empty')).toBe(false);
  });

  it('asks before deleting a group holding groups, naming them, then deletes them all', async () => {
    const s = setup();
    await expect(remove(s, actor(at('south')), 'south')).resolves.toMatchObject({
      status: 409,
      body: {
        error: 'conflict',
        problems: [{ path: 'id', code: 'confirm-required' }],
        ids: ['south', 'inner', 'deep'],
      },
    });
    expect(s.rows().has('south')).toBe(true);
    await expect(remove(s, actor(at('south')), 'south', true)).resolves.toMatchObject({ status: 200 });
    expect(s.rows().has('deep')).toBe(false);
  });

  it('refuses a group with units (409), a unit (422), an unknown place (404) and a place outside the grant (403)', async () => {
    const s = setup();
    await expect(remove(s, actor(at('net')), 'north')).resolves.toMatchObject({
      status: 409,
      body: { problems: [{ code: 'has-units' }] },
    });
    await expect(remove(s, actor(at('net')), 'shop1')).resolves.toMatchObject({
      status: 422,
      body: { problems: [{ code: 'not-a-group' }] },
    });
    await expect(remove(s, actor(at('net')), 'ghost')).resolves.toMatchObject({
      status: 404,
      body: { error: 'not-found' },
    });
    await expect(remove(s, actor(at('north')), 'empty')).resolves.toMatchObject({
      status: 403,
      body: { problems: [{ path: 'id', code: 'forbidden' }] },
    });
    await expect(remove(s, actor(at('net')), 'a/b')).resolves.toMatchObject({
      status: 422,
      body: { problems: [{ code: 'invalid-id' }] },
    });
    expect(s.rows().size).toBe(11);
  });
});

describe('GET /network/address', () => {
  it('answers whether the address is free, and frees a place its own address', async () => {
    const s = setup();
    const caller = actor(at('north'));
    await expect(address(s, caller, { parentId: 'north', address: ' shop-one ' })).resolves.toEqual({
      status: 200,
      body: { data: { address: 'shop-one', free: false } },
    });
    await expect(address(s, caller, { parentId: 'north', address: 'new-one' })).resolves.toMatchObject({
      body: { data: { free: true } },
    });
    await expect(
      address(s, caller, {
        parentId: 'north',
        address: 'shop-one',
        exceptId: 'shop1',
      }),
    ).resolves.toMatchObject({
      body: { data: { free: true } },
    });
    await expect(address(s, actor(at('net')), { parentId: 'north', address: 'new-one' })).resolves.toMatchObject({
      status: 200,
      body: { data: { free: true } },
    });
  });

  it('refuses a blank field (422), an unknown parent (404) and a parent outside the grant (403)', async () => {
    const s = setup();
    const caller = actor(at('north'));
    await expect(address(s, caller, { parentId: 'north' })).resolves.toMatchObject({
      status: 422,
      body: { problems: [{ path: 'address' }] },
    });
    await expect(address(s, caller, { address: 'x' })).resolves.toMatchObject({
      status: 422,
      body: { problems: [{ path: 'parentId' }] },
    });
    await expect(address(s, caller, { parentId: 'ghost', address: 'x' })).resolves.toMatchObject({ status: 404 });
    await expect(address(s, caller, { parentId: 'south', address: 'x' })).resolves.toMatchObject({ status: 403 });
    expect(s.calls).not.toContain('addressTaken');
  });
});

describe('createApiTenantNetwork with places: startup validation', () => {
  it('names the missing key', () => {
    const { port } = memoryHost(network());
    const base = { isEnabled: () => true, logger: { error: vi.fn() } };
    const transaction = <T>(work: (tx: FakeTx) => Promise<T>) => work({ rows: new Map() });
    const access = () => [];
    expect(() => createApiTenantNetwork({ ...base, places: port, access })).toThrow(/network\.transaction/);
    expect(() => createApiTenantNetwork({ ...base, transaction, access })).toThrow(/network\.places/);
    expect(() =>
      createApiTenantNetwork({
        ...base,
        places: port,
        transaction,
        can: () => true,
      }),
    ).toThrow(/network\.access/);
    expect(() => createApiTenantNetwork({ ...base, places: port, transaction })).toThrow(/network\.access/);
    expect(() =>
      createApiTenantNetwork({
        ...base,
        places: port,
        transaction,
        access,
        treeLimit: 0,
      }),
    ).toThrow(/network\.treeLimit/);
    expect(() =>
      createApiTenantNetwork({
        ...base,
        places: port,
        transaction,
        access,
        treeLimit: 1.5,
      }),
    ).toThrow(TenantConfigError);
    expect(() => createApiTenantNetwork({ ...base, places: port, transaction, access })).not.toThrow();
  });
});
