/**
 * The overview frame's test data (FUT-8361): a network with groups at two
 * depths, a unit straight under it, a group with no unit, and copy whose
 * every word is marked, so a test can tell the host's word from the
 * package's.
 */
import type { TenantNetworkTreePlace } from '../network/client-types';
import type {
  TenantOverviewCopy,
  TenantOverviewFigure,
  TenantOverviewNotice,
  TenantOverviewValues,
  TenantOverviewWebConfig,
} from '../network/overview/react';

type Kind = TenantNetworkTreePlace['kind'];

export const place = (id: string, parentId: string | null, kind: Kind, name: string): TenantNetworkTreePlace => ({
  id,
  parentId,
  kind,
  name,
  address: `addr-${id}`,
  code: null,
  canManage: false,
});

/**
 * net
 * ├─ north (group, first: open at the top)
 * │  ├─ north-a (group)
 * │  │  └─ u1 Alpha
 * │  └─ u2 Beta
 * ├─ south (group)
 * │  └─ u3 Gamma
 * ├─ u4 Delta (no numbers given)
 * └─ hollow (group, no unit)
 */
export const PLACES: readonly TenantNetworkTreePlace[] = [
  place('net', null, 'network', 'Net'),
  place('north', 'net', 'group', 'North'),
  place('north-a', 'north', 'group', 'North A'),
  place('u1', 'north-a', 'unit', 'Alpha'),
  place('u2', 'north', 'unit', 'Beta'),
  place('south', 'net', 'group', 'South'),
  place('u3', 'south', 'unit', 'Gamma'),
  place('u4', 'net', 'unit', 'Delta'),
  place('hollow', 'net', 'group', 'Hollow'),
];

/** A grant at two groups: north (with north-a) and south, no network above them. */
export const TWO_TOPS: readonly TenantNetworkTreePlace[] = PLACES.filter((each) => ['north', 'north-a', 'u1', 'u2', 'south', 'u3'].includes(each.id));

/** A grant at two units only: Alpha and Gamma, with no group or network above them. */
export const UNITS_ONLY: readonly TenantNetworkTreePlace[] = PLACES.filter((each) => each.id === 'u1' || each.id === 'u3');

export const VALUES: TenantOverviewValues = {
  u1: { sales: 100, waiting: 2, up: 1 },
  u2: { sales: 50, waiting: 1, up: 1 },
  u3: { sales: 30, waiting: 0, up: 0 },
};

export const FIGURES: readonly TenantOverviewFigure[] = [
  { key: 'sales', label: '«Sales»', column: '«Sales col»', format: (total) => `$${total}` },
  { key: 'waiting', label: '«Waiting»', column: '«Waiting col»', format: (total) => String(total) },
  { key: 'up', label: '«Up»', format: (total, units) => `${total} «of» ${units}` },
];

export const URGENCY = ['late', 'closed', 'till', 'out'] as const;

export const notice = (id: string, placeId: string, kind: string): TenantOverviewNotice => ({
  id,
  placeId,
  kind,
  title: `«${kind} title»`,
  detail: `«${kind} detail»`,
});

export const COPY: TenantOverviewCopy = {
  title: '«Overview»',
  pathLabel: '«Path»',
  placesColumn: '«Places»',
  unitCount: (count) => `«${count} units»`,
  toggle: (name) => `«toggle ${name}»`,
  noFigure: '«none»',
  attentionHeading: '«Attention»',
  nothingPending: '«Nothing»',
  see: '«See»',
  seeLabel: (title, unit) => `«see ${title} at ${unit}»`,
  more: (count) => `«${count} more»`,
  loading: '«Loading»',
  failed: '«Failed»',
  retry: '«Retry»',
  emptyTitle: '«Empty»',
  emptyBody: '«Empty body»',
};

export const config = (overrides: Partial<TenantOverviewWebConfig> = {}): TenantOverviewWebConfig => ({
  isEnabled: () => true,
  copy: COPY,
  figures: FIGURES,
  urgency: URGENCY,
  ...overrides,
});

/**
 * A unit under a unit, at three depths (FUT-9154): a hotel with its
 * restaurants, one of which has a bar of its own, beside a group.
 *
 * net
 * ├─ hotel (unit)
 * │  ├─ rest-a (unit)
 * │  │  └─ bar (unit)
 * │  └─ rest-b (unit, no numbers given)
 * └─ south (group)
 *    └─ u3 Gamma
 */
export const NESTED: readonly TenantNetworkTreePlace[] = [
  place('net', null, 'network', 'Net'),
  place('hotel', 'net', 'unit', 'Hotel'),
  place('rest-a', 'hotel', 'unit', 'Rest A'),
  place('bar', 'rest-a', 'unit', 'Bar'),
  place('rest-b', 'hotel', 'unit', 'Rest B'),
  place('south', 'net', 'group', 'South'),
  place('u3', 'south', 'unit', 'Gamma'),
];

export const NESTED_VALUES: TenantOverviewValues = {
  hotel: { sales: 10, waiting: 1, up: 1 },
  'rest-a': { sales: 4, waiting: 2, up: 1 },
  bar: { sales: 1, waiting: 3, up: 0 },
  u3: { sales: 30, waiting: 0, up: 0 },
};
