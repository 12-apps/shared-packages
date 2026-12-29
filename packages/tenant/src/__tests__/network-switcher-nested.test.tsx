// @vitest-environment jsdom
/**
 * The switcher on the network's one tree model (FUT-9271): a unit under a
 * unit under a unit, inside a group, folds and opens level by level, the
 * group counts every unit at any depth and no unit row names a count.
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  createWebTenantNetwork,
  type TenantNetworkSwitcherCopy,
  type TenantNetworkSwitcherProps,
  type TenantNetworkTreePlace,
} from '../network/react';
import { config, fakeClient } from './network-screen-fixtures';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const WORDS: TenantNetworkSwitcherCopy = {
  title: '«title»',
  open: (name) => `«${name}, switch»`,
  search: '«search»',
  nothingFound: '«nothingFound»',
  recent: '«recent»',
  network: '«network»',
  outside: '«outside»',
  add: '«add»',
  choose: (name) => `«go ${name}»`,
};

const place = (id: string, parentId: string | null, kind: TenantNetworkTreePlace['kind'], name: string): TenantNetworkTreePlace => ({
  id,
  parentId,
  kind,
  name,
  address: `addr-${id}`,
  code: null,
  canManage: false,
});

/** net › South (group) › Hotel (unit) › Rest A (unit) › Bar (unit), Rest B beside Rest A, and Extra at the top. */
const NESTED: readonly TenantNetworkTreePlace[] = [
  place('net', null, 'network', 'Net'),
  place('south', 'net', 'group', 'South'),
  place('hotel', 'south', 'unit', 'Hotel'),
  place('rest-a', 'hotel', 'unit', 'Rest A'),
  place('bar', 'rest-a', 'unit', 'Bar'),
  place('rest-b', 'hotel', 'unit', 'Rest B'),
  place('x', 'net', 'unit', 'Extra'),
];

async function openSwitcher(): Promise<HTMLElement> {
  const cfg = config(fakeClient({ places: [...NESTED], truncated: false }), { switcher: { copy: WORDS } });
  const { Switcher } = createWebTenantNetwork(cfg);
  if (!Switcher) throw new Error('no Switcher');
  const onChoose = vi.fn<TenantNetworkSwitcherProps['onChoose']>();
  render(<Switcher current={{ id: 'x', name: 'Extra' }} onChoose={onChoose} />);
  fireEvent.click(await screen.findByTestId('switcher-trigger'));
  return screen.findByRole('dialog');
}

describe('a unit under a unit in the switcher (FUT-9271)', () => {
  it('opens each level that holds units, the group counting them all and no unit row naming a count', async () => {
    const dialog = await openSwitcher();
    const row = (id: string) => within(dialog).queryByTestId(`switcher-row-${id}`);
    const toggle = (name: string) => within(dialog).getByRole('button', { name: `«toggle ${name}»` });
    expect(row('net')?.textContent).toContain('«5 units»');
    expect(row('south')?.textContent).toContain('«4 units»');
    expect(row('hotel')).toBeNull();

    fireEvent.click(toggle('South'));
    expect(row('hotel')?.textContent).not.toContain('units»');
    expect(row('rest-a')).toBeNull();

    fireEvent.click(toggle('Hotel'));
    expect(row('rest-a')?.textContent).not.toContain('units»');
    expect(row('rest-b')).toBeTruthy();
    expect(row('bar')).toBeNull();

    fireEvent.click(toggle('Rest A'));
    expect(row('bar')).toBeTruthy();
    const toggles = within(dialog)
      .getAllByTestId(/^switcher-toggle-/)
      .map((button) => button.dataset.testid)
      .filter((id) => !id?.endsWith('-icon'));
    expect(toggles).toEqual(['switcher-toggle-south', 'switcher-toggle-hotel', 'switcher-toggle-rest-a']);
  });
});
