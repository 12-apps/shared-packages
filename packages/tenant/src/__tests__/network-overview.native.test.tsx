/**
 * The network overview on a device (FUT-9323): the same factory under the
 * `react-native` condition, drawn by `@12-apps/ui`'s native renderers, with
 * the same places, figures, notices and test ids as a browser's.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createWebTenantOverview, type TenantOverviewRead } from '../network/overview/react';
import { COPY, PLACES, VALUES, config, notice } from './network-overview-fixtures';

afterEach(cleanup);

const READY: TenantOverviewRead = {
  state: 'ready',
  places: PLACES,
  values: VALUES,
  notices: [notice('n1', 'u1', 'late'), notice('n2', 'u3', 'closed')],
};

function overview(read: TenantOverviewRead = READY, placeId?: string) {
  const { NetworkOverview } = createWebTenantOverview(config());
  const on = { onOpenPlace: vi.fn(), onOpenUnit: vi.fn(), onSeeNotice: vi.fn() };
  const view = render(<NetworkOverview read={read} placeId={placeId} {...on} />);
  return { ...on, open: (id: string) => view.rerender(<NetworkOverview read={read} placeId={id} {...on} />) };
}

describe('the network overview on a device', () => {
  it('sums the figures and draws a row for each place, its group open', () => {
    overview();
    expect(screen.getByRole('heading', { level: 1, name: COPY.title })).toBeTruthy();
    expect(screen.getByTestId('tenant-overview-figure-sales').textContent).toContain('$180');
    expect(screen.getByTestId('tenant-overview-cell-north-sales').textContent).toBe('$150');
    expect(screen.getByTestId('tenant-overview-cell-u4-sales').textContent).toBe(COPY.noFigure);
    expect(screen.getByTestId('tenant-overview-row-u2')).toBeTruthy();
    fireEvent.click(screen.getByTestId('tenant-overview-toggle-north'));
    expect(screen.queryAllByTestId('tenant-overview-row-u2')).toHaveLength(0);
  });

  it('opens a unit, sees a notice and names its button after both', () => {
    const { onOpenUnit, onSeeNotice } = overview();
    fireEvent.click(screen.getByTestId('tenant-overview-open-u4'));
    expect(onOpenUnit).toHaveBeenCalledWith('u4');
    const see = screen.getByTestId('tenant-overview-see-n1');
    expect(see.getAttribute('aria-label')).toBe('«see «late title» at Alpha»');
    fireEvent.click(see);
    expect(onSeeNotice).toHaveBeenCalledWith(expect.objectContaining({ id: 'n1' }));
  });

  it('opens a group, shows its path and goes back up by it', () => {
    const { onOpenPlace, open } = overview();
    fireEvent.click(screen.getByTestId('tenant-overview-open-north'));
    expect(onOpenPlace).toHaveBeenLastCalledWith('north');
    open('north');
    expect(screen.getByTestId('tenant-overview-title').textContent).toBe('North');
    fireEvent.click(screen.getByTestId('tenant-overview-path-net'));
    expect(onOpenPlace).toHaveBeenLastCalledWith('net');
  });

  it('says loading, a failed read with its retry, and an empty group', () => {
    const onRetry = vi.fn();
    overview({ state: 'loading' });
    expect(screen.getByTestId('tenant-overview-loading')).toBeTruthy();
    cleanup();
    overview({ state: 'failed', onRetry });
    fireEvent.click(screen.getByText(COPY.retry));
    expect(onRetry).toHaveBeenCalledTimes(1);
    cleanup();
    overview(READY, 'hollow');
    expect(screen.getByTestId('tenant-overview-empty').textContent).toContain(COPY.emptyBody);
  });

  it('a short store name keeps a 40px wide button', () => {
    overview();
    const buttons = screen.getAllByTestId(/^tenant-overview-open-/);
    expect(buttons.length).toBeGreaterThan(1);
    for (const button of buttons) {
      expect([getComputedStyle(button).minWidth, getComputedStyle(button).minHeight]).toEqual(['40px', '40px']);
      expect(getComputedStyle(button).justifyContent).not.toBe('center');
    }
  });

  it('a short name in the path keeps a 40px wide button', () => {
    overview(READY, 'north-a');
    const steps = screen.getAllByTestId(/^tenant-overview-path-/);
    expect(steps.length).toBeGreaterThan(1);
    for (const step of steps) expect(getComputedStyle(step).minWidth).toBe('40px');
  });

  it('lets a long name wrap and keeps a figure whole, under its column', () => {
    overview();
    const name = screen.getByTestId('tenant-overview-open-u4');
    expect(getComputedStyle(name).flexShrink).toBe('1');
    expect(getComputedStyle(name.parentElement!).flexShrink).toBe('1');
    const cell = getComputedStyle(screen.getByTestId('tenant-overview-cell-u4-sales').parentElement!);
    // The column's width is the cell's floor, not its size: a text the reader made larger takes the room it needs.
    expect(cell.minWidth).toBe('123px');
    expect(cell.width).not.toBe('123px');
    // A device ends a one-line text that does not fit with "…": a figure wider than the card's line at the reader's
    // font size wraps whole instead, so no digit of it is ever cut (FUT-9635 R2-C1).
    const figures = screen.getAllByTestId(/^tenant-overview-cell-/);
    expect(figures.length).toBeGreaterThan(1);
    for (const drawn of figures) {
      const figure = getComputedStyle(drawn);
      expect(figure.textOverflow).not.toBe('ellipsis');
      expect(figure.whiteSpace).not.toBe('nowrap');
      expect(figure.overflow).not.toBe('hidden');
    }
  });
});
