// @vitest-environment jsdom
/**
 * The total that leads the figures is whole on one line (FUT-9782): at 390,
 * "R$ 11.234.566,99" broke after its "R$". It keeps its 44 px where that fits;
 * the other figures, at 28 px, still wrap rather than widen the card.
 */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { createWebTenantOverview } from '../network/overview/react';
import { PLACES, VALUES, config } from './network-overview-fixtures';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function figure(key: string): HTMLElement {
  return screen.getByTestId(`tenant-overview-figure-${key}`).lastElementChild as HTMLElement;
}

function draw(): void {
  const { NetworkOverview } = createWebTenantOverview(config());
  render(<NetworkOverview read={{ state: 'ready', places: PLACES, values: VALUES, notices: [] }} onOpenPlace={vi.fn()} onOpenUnit={vi.fn()} onSeeNotice={vi.fn()} />);
}

it('draws a total wider than the card smaller, on one line, and no other figure', () => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(324);
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function width(this: HTMLElement) {
    return Math.max(324, 360 * Number(this.style.getPropertyValue('--ui-text-fit') || 1));
  });
  draw();
  const lead = figure('sales');
  expect(getComputedStyle(lead).whiteSpace).toBe('nowrap');
  expect(Number(lead.style.getPropertyValue('--ui-text-fit'))).toBeCloseTo(0.9, 2);
  for (const key of ['waiting', 'up']) {
    expect(getComputedStyle(figure(key)).overflowWrap).toBe('anywhere');
    expect(getComputedStyle(figure(key)).whiteSpace).not.toBe('nowrap');
  }
});

it('keeps the size of a total that fits', () => {
  draw();
  expect(figure('sales').style.getPropertyValue('--ui-text-fit')).toBe('');
  expect(getComputedStyle(figure('sales')).fontSize).toContain('2.75rem');
});
