import { act, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { UiProvider } from '../../../provider/UiProvider';
import { Text } from './Text';

/**
 * `fitLine` (FUT-9782): one line, whole, at its own size where that fits and
 * only as much smaller as it needs where it does not. jsdom lays out nothing,
 * so the box's room and the line's width at full size are stated here, and the
 * line's width follows the share the component wrote.
 */
const SHARE = '--ui-text-fit';
const HELD = '--ui-text-fit-width';
let room = 324;
const WIDTHS: Record<string, number> = { 'R$ 45,00': 180, 'R$ 11.234.566,99': 360, 'R$ 999.999.999,99': 386 };
let resized: (() => void)[] = [];

const shareOf = (el: Element): number => Number((el as HTMLElement).style.getPropertyValue(SHARE) || 1);

beforeEach(() => {
  room = 324;
  resized = [];
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => room);
  // Never under the box's own width, as a browser reports it; a rounding px over the plain share.
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function width(this: HTMLElement) {
    const own = WIDTHS[this.textContent ?? ''] ?? 0;
    const share = shareOf(this);
    return Math.max(room, Math.ceil(own * share) + (share < 1 && share > 0.895 ? 1 : 0));
  });
  vi.stubGlobal('ResizeObserver', class {
    constructor(private readonly changed: () => void) {}
    observe(): void { resized.push(this.changed); }
    disconnect(): void { resized = resized.filter((other) => other !== this.changed); }
  });
  vi.stubGlobal('requestAnimationFrame', (run: () => void) => { run(); return 1; });
  vi.stubGlobal('cancelAnimationFrame', () => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const Lead = ({ children }: { children: string }) => <Text variant="figure" size={44} fitLine dataTestId="lead">{children}</Text>;
const lead = (): HTMLElement => screen.getByTestId('lead');

describe('a fitted line', () => {
  it('keeps its own size where it fits, and asks for no width of its own', () => {
    render(<Lead>R$ 45,00</Lead>);
    expect(lead().style.getPropertyValue(SHARE)).toBe('');
    expect(lead().style.getPropertyValue(HELD)).toBe('');
    expect(getComputedStyle(lead()).fontSize).toMatch(/^calc\(\(?2\.75rem\)? \* var\(--ui-text-fit\)\)$/);
    expect(getComputedStyle(lead()).getPropertyValue(SHARE)).toBe('1');
  });

  it.each(['R$ 11.234.566,99', 'R$ 999.999.999,99'])('draws %s whole, smaller before the first paint, as near its size as the box allows', (figure) => {
    render(<Lead>{figure}</Lead>);
    const share = shareOf(lead());
    expect(lead().scrollWidth).toBeLessThanOrEqual(lead().clientWidth);
    expect(share).toBeLessThan(1);
    // Two hundredths under the share that fits is a smaller figure than the line needs.
    expect(share).toBeGreaterThan(room / WIDTHS[figure]! - 0.02);
    // The box still asks for the full-size width, so its neighbours stay and it notices a wider parent.
    expect(lead().style.getPropertyValue(HELD)).toBe(`${WIDTHS[figure]}px`);
  });

  it('is one line that is never cut, clamped, faded or broken, whatever else is asked', () => {
    render(<Text fitLine truncate lines={2} balance wrapAnywhere preserveLines dataTestId="lead">R$ 999.999.999,99</Text>);
    const style = getComputedStyle(lead());
    expect(style.display).toBe('block');
    expect(style.whiteSpace).toBe('nowrap');
    expect(style.textOverflow).not.toBe('ellipsis');
    expect(style.overflow).not.toBe('hidden');
    expect(style.maxWidth).toBe('100%');
    // A faded size is measured half way, and drawn too wide first.
    expect(style.transition).toMatch(/^none/);
    expect(lead()).not.toHaveAttribute('fitline');
  });

  it('follows its text and its box both ways', () => {
    const { rerender } = render(<Lead>R$ 45,00</Lead>);
    rerender(<Lead>R$ 999.999.999,99</Lead>);
    expect(shareOf(lead())).toBeLessThan(1);
    room = 200;
    act(() => resized.forEach((changed) => changed()));
    expect(shareOf(lead())).toBeLessThan(0.53);
    room = 900;
    act(() => resized.forEach((changed) => changed()));
    expect(lead().style.getPropertyValue(SHARE)).toBe('');
    room = 324;
    rerender(<Lead>R$ 45,00</Lead>);
    expect(lead().style.getPropertyValue(HELD)).toBe('');
  });

  it('fits the size `below` draws too', () => {
    render(<Text size={44} below={{ width: 200, size: 20 }} fitLine dataTestId="lead">R$ 45,00</Text>);
    const css = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules].map((rule) => rule.cssText)).join('\n');
    expect(css).toMatch(/@container[^{]*\{[^}]*font-size:\s*calc\([^;]*var\(--ui-text-fit\)\)/);
  });

  it('hands its ref the element, stops watching once gone, and does without a ResizeObserver', () => {
    const ref = React.createRef<HTMLElement>();
    const { unmount } = render(<Text fitLine ref={ref} dataTestId="lead">R$ 45,00</Text>);
    expect(ref.current).toBe(lead());
    expect(resized).toHaveLength(1);
    unmount();
    expect(resized).toHaveLength(0);
    vi.stubGlobal('ResizeObserver', undefined);
    render(<Lead>R$ 999.999.999,99</Lead>);
    expect(shareOf(lead())).toBeLessThan(1);
  });

  it('draws the same under a provider', () => {
    render(<UiProvider><Lead>R$ 999.999.999,99</Lead></UiProvider>);
    expect(shareOf(lead())).toBeLessThan(1);
  });
});

it('leaves a text that did not ask with its fade, its span and nothing measured', () => {
  render(<Text dataTestId="plain">R$ 999.999.999,99</Text>);
  const plain = screen.getByTestId('plain');
  expect(getComputedStyle(plain).transition).toContain('0.2s');
  expect(getComputedStyle(plain).whiteSpace).not.toBe('nowrap');
  expect(plain.style.length).toBe(0);
  expect(resized).toHaveLength(0);
});

/** Never called: read by the type check alone. */
export const typed = (): React.ReactNode => (
  <>
    <Text fitLine>whole</Text>
    {/* @ts-expect-error a switch, not a size */}
    <Text fitLine={12}>whole</Text>
  </>
);
