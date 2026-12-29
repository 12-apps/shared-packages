// @vitest-environment jsdom
/**
 * The overview on the network's one tree model (FUT-9271): a unit under a
 * unit under a unit, inside a group. The group counts and sums every unit at
 * any depth, a unit row has its own number and no count, and a unit is never
 * the open place.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createWebTenantOverview, type TenantOverviewProps, type TenantOverviewValues } from '../network/overview/react';
import type { TenantNetworkTreePlace } from '../network/client-types';
import { config, place } from './network-overview-fixtures';

afterEach(() => {
  cleanup();
});

/** net › South (group) › Hotel (unit) › Rest A (unit) › Bar (unit), and Gamma beside Hotel. */
const DEEP: readonly TenantNetworkTreePlace[] = [
  place('net', null, 'network', 'Net'),
  place('south', 'net', 'group', 'South'),
  place('hotel', 'south', 'unit', 'Hotel'),
  place('rest-a', 'hotel', 'unit', 'Rest A'),
  place('bar', 'rest-a', 'unit', 'Bar'),
  place('u3', 'south', 'unit', 'Gamma'),
];

const DEEP_VALUES: TenantOverviewValues = {
  hotel: { sales: 10, waiting: 1, up: 1 },
  'rest-a': { sales: 4, waiting: 2, up: 1 },
  bar: { sales: 1, waiting: 3, up: 0 },
  u3: { sales: 30, waiting: 0, up: 0 },
};

function draw(placeId?: string) {
  const { NetworkOverview } = createWebTenantOverview(config());
  const actions = { onOpenPlace: vi.fn(), onOpenUnit: vi.fn(), onSeeNotice: vi.fn() };
  const props: TenantOverviewProps = {
    read: { state: 'ready', places: DEEP, values: DEEP_VALUES, notices: [] },
    placeId,
    ...actions,
  };
  render(<NetworkOverview {...props} />);
  return actions;
}

const text = (id: string): string | null => screen.getByTestId(id).textContent;

describe('a unit under a unit in the overview (FUT-9271)', () => {
  it('counts and sums every unit under the group at any depth, a unit row its own number and no count', async () => {
    draw();
    expect(text('tenant-overview-count-south')).toBe('«4 units»');
    expect(text('tenant-overview-cell-south-waiting')).toBe('6');
    expect(screen.getByTestId('tenant-overview-toggle-south').getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(screen.getByTestId('tenant-overview-toggle-hotel'));
    expect(text('tenant-overview-cell-hotel-waiting')).toBe('1');
    expect(text('tenant-overview-cell-rest-a-waiting')).toBe('2');
    await waitFor(() => expect(screen.queryByTestId('tenant-overview-count-hotel')).toBeNull());
    await waitFor(() => expect(screen.queryByTestId('tenant-overview-count-rest-a')).toBeNull());
    fireEvent.click(screen.getByTestId('tenant-overview-toggle-rest-a'));
    expect(text('tenant-overview-cell-bar-waiting')).toBe('3');
    await waitFor(() => expect(screen.queryByTestId('tenant-overview-toggle-bar')).toBeNull());
  });

  it('opens the group with the hotel first open, and never opens a unit as the frame', () => {
    draw('south');
    expect(text('tenant-overview-places-column')).toBe('South');
    expect(screen.getByTestId('tenant-overview-toggle-hotel').getAttribute('aria-expanded')).toBe('true');
    expect(text('tenant-overview-cell-rest-a-sales')).toBe('$4');
    cleanup();
    const { onOpenPlace, onOpenUnit } = draw('rest-a');
    expect(text('tenant-overview-places-column')).toBe('«Places»');
    fireEvent.click(screen.getByTestId('tenant-overview-open-south'));
    expect(onOpenPlace.mock.calls).toEqual([['south']]);
    expect(onOpenUnit).not.toHaveBeenCalled();
  });
});
