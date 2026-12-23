/**
 * The network screens' fixtures: an invented pack (no language the package
 * was written in, so every word on screen is provably config), a demo tree,
 * and a client that answers from memory and records each call.
 */
import { vi } from 'vitest';

import type {
  TenantNetworkAnswer,
  TenantNetworkClient,
  TenantNetworkCopy,
  TenantNetworkDeleteResult,
  TenantNetworkUnitCopy,
  TenantNetworkUnitsConfig,
  TenantNetworkTree,
  TenantNetworkTreePlace,
  TenantNetworkWebConfig,
  TenantNetworkBulkResult,
} from '../network/react';

const say = (key: string): string => `«${key}»`;

export const PACK: TenantNetworkCopy = {
  heading: say('heading'),
  unitCount: (count) => `«${count} units»`,
  toggle: (name) => `«toggle ${name}»`,
  edit: say('edit'),
  editLabel: (name) => `«edit ${name}»`,
  newGroup: say('newGroup'),
  loading: say('loading'),
  readFailed: say('readFailed'),
  readForbidden: say('readForbidden'),
  retry: say('retry'),
  emptyTitle: say('emptyTitle'),
  emptyBody: say('emptyBody'),
  truncated: say('truncated'),
  close: say('close'),
  name: say('name'),
  networkName: say('networkName'),
  nameRequired: say('nameRequired'),
  parent: say('parent'),
  atNetwork: (name) => `«straight in ${name}»`,
  groupHint: say('groupHint'),
  create: say('create'),
  moveHint: say('moveHint'),
  deleteBlocked: say('deleteBlocked'),
  deleteGroup: say('deleteGroup'),
  deleteQuestion: (name) => `«delete ${name}?»`,
  deleteBody: (name, groups) => `«${name} goes with ${groups} groups»`,
  deleteIrreversible: say('deleteIrreversible'),
  deleteConfirm: say('deleteConfirm'),
  deleteCancel: say('deleteCancel'),
  save: say('save'),
  refusals: {
    forbidden: say('r.forbidden'),
    gone: say('r.gone'),
    nameTaken: say('r.nameTaken'),
    codeTaken: say('r.codeTaken'),
    badParent: say('r.badParent'),
    changed: say('r.changed'),
    hasUnits: say('r.hasUnits'),
    invalid: say('r.invalid'),
    failed: say('r.failed'),
    lost: say('r.lost'),
  },
  done: { created: say('d.created'), moved: say('d.moved'), deleted: say('d.deleted'), saved: say('d.saved') },
};

export const UNIT_PACK: TenantNetworkUnitCopy = {
  addUnit: say('addUnit'),
  unitName: say('unitName'),
  unitNamePlaceholder: say('unitNamePlaceholder'),
  address: say('address'),
  addressPrefix: say('prefix'),
  addressFree: (address) => `«${address} is free»`,
  addressTaken: (address) => `«${address} is taken»`,
  addressRequired: say('addressRequired'),
  contact: say('contact'),
  contactPlaceholder: say('contactPlaceholder'),
  contactInvalid: say('contactInvalid'),
  unitHint: say('unitHint'),
  createUnit: say('createUnit'),
  code: say('code'),
  codePlaceholder: say('codePlaceholder'),
  codeHint: say('codeHint'),
  unitMoveHint: say('unitMoveHint'),
  moveAddressTaken: say('moveAddressTaken'),
  unitCreated: say('unitCreated'),
};

/** The host's unit words and addresses: a unit's address is its name's, lower-cased, with no spaces. */
export const UNITS: TenantNetworkUnitsConfig = {
  copy: UNIT_PACK,
  addressFor: ({ name }) => `shop-${name.toLowerCase().replace(/\s+/g, '-')}`,
  normalizeAddress: (typed) => typed.toLowerCase().replace(/\s+/g, '-'),
  finalizeAddress: (typed) => typed.toLowerCase().replace(/\s+/g, '-').replace(/-+$/, ''),
};

const place = (
  id: string,
  parentId: string | null,
  kind: TenantNetworkTreePlace['kind'],
  name: string,
  extra: Partial<TenantNetworkTreePlace> = {},
): TenantNetworkTreePlace => ({
  id,
  parentId,
  kind,
  name,
  address: `addr-${id}`,
  code: null,
  canManage: true,
  ...extra,
});

/**
 * net
 * ├─ north (group, 2 units: u1, u2 via north-a)
 * │  ├─ u1
 * │  └─ north-a (group)
 * │     └─ u2 (code 014)
 * ├─ empty (group)
 * │  └─ empty-in (group)
 * ├─ leaf (group)
 * └─ u3
 */
export const PLACES: readonly TenantNetworkTreePlace[] = [
  place('net', null, 'network', 'Net'),
  place('north', 'net', 'group', 'North'),
  place('empty', 'net', 'group', 'Empty'),
  place('leaf', 'net', 'group', 'Leaf'),
  place('u3', 'net', 'unit', 'Unit three'),
  place('u1', 'north', 'unit', 'Unit one'),
  place('north-a', 'north', 'group', 'North A'),
  place('empty-in', 'empty', 'group', 'Empty inside'),
  place('u2', 'north-a', 'unit', 'Unit two', { code: '014' }),
];

type Fail = Extract<TenantNetworkAnswer<unknown>, { ok: false }>;

export interface FakeClient extends TenantNetworkClient {
  readTree: ReturnType<typeof vi.fn<TenantNetworkClient['readTree']>>;
  writePlaces: ReturnType<typeof vi.fn<TenantNetworkClient['writePlaces']>>;
  deletePlace: ReturnType<typeof vi.fn<TenantNetworkClient['deletePlace']>>;
  checkAddress: ReturnType<typeof vi.fn<NonNullable<TenantNetworkClient['checkAddress']>>>;
}

/** The addresses `checkAddress` answers as in use. */
const TAKEN_ADDRESSES = new Set(['addr-u1', 'shop-taken']);

/** A client answering from `tree`; a write creates `new-1` or echoes the id. */
export function fakeClient(tree: TenantNetworkTree = { places: [...PLACES], truncated: false }): FakeClient {
  const ok = <T>(data: T): Promise<TenantNetworkAnswer<T>> => Promise.resolve({ ok: true, data });
  return {
    readTree: vi.fn(() => ok(tree)),
    writePlaces: vi.fn((body) =>
      ok<TenantNetworkBulkResult>({
        validateOnly: false,
        results: body.rows.map((row, index) => ({
          index,
          id: 'id' in row ? row.id : 'new-1',
          action: 'id' in row ? ('updated' as const) : ('created' as const),
        })),
      }),
    ),
    checkAddress: vi.fn((query) => ok({ address: query.address, free: !TAKEN_ADDRESSES.has(query.address) })),
    deletePlace: vi.fn((id) => {
      const below = tree.places.filter((each) => each.parentId === id).map((each) => each.id);
      return ok<TenantNetworkDeleteResult>({ deleted: [id, ...below] });
    }),
  };
}

export const refuse = (status: number, problems: Fail['problems'] = []): Promise<Fail> =>
  Promise.resolve({ ok: false, status, problems });

export function config(client: TenantNetworkClient, overrides: Partial<TenantNetworkWebConfig> = {}): TenantNetworkWebConfig {
  return {
    isEnabled: () => true,
    copy: PACK,
    client,
    notify: vi.fn(),
    addressFor: ({ name, parent }) => `${parent.address}/${name.toLowerCase()}`,
    onError: vi.fn(),
    ...overrides,
  };
}
