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
const ROOM = 324;
const room = vi.fn<() => number>();
const ENDLESS = 'a line thousands of times its box';
const WIDTHS: Record<string, number> = { 'R$ 45,00': 180, 'R$ 11.234.566,99': 360, 'R$ 999.999.999,99': 386, [ENDLESS]: 5000 };
const watching = new Set<() => void>();

/** The line has this much room, and nobody is told. */
const narrow = (width: number): void => {
  room.mockReturnValue(width);
};
/** The box takes this width, and whoever watches it is told. */
const resize = (width: number): void => {
  narrow(width);
  act(() => watching.forEach((changed) => changed()));
};
const shareOf = (el: Element): number => Number((el as HTMLElement).style.getPropertyValue(SHARE) || 1);
/** What the line takes at the share it is drawn at: a rounding px over the plain share. */
const lineWidth = (el: Element): number => {
  const share = shareOf(el);
  return Math.ceil((WIDTHS[el.textContent ?? ''] ?? 0) * share) + (share < 1 && share > 0.895 ? 1 : 0);
};

beforeEach(() => {
  room.mockReset().mockReturnValue(ROOM);
  watching.clear();
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => room());
  // Never under the box's own width, as a browser reports it.
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function width(this: HTMLElement) {
    return Math.max(room(), lineWidth(this));
  });
  vi.stubGlobal('ResizeObserver', class {
    constructor(private readonly changed: () => void) {}
    observe(): void { watching.add(this.changed); }
    disconnect(): void { watching.delete(this.changed); }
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
    // jsdom resolves no `calc()`: the size a browser reads back while no share is written.
    const styles = window.getComputedStyle.bind(window);
    vi.stubGlobal('getComputedStyle', (el: Element) => Object.assign(Object.create(styles(el)), { fontSize: shareOf(el) === 1 ? '40px' : '1px' }));
    render(<Lead>{figure}</Lead>);
    const share = shareOf(lead());
    expect(lineWidth(lead())).toBeLessThanOrEqual(ROOM);
    expect(share).toBeLessThan(1);
    // Two hundredths under the share that fits is a smaller figure than the line needs.
    expect(share).toBeGreaterThan(ROOM / WIDTHS[figure]! - 0.02);
    // The box still asks for the full-size width, so its neighbours stay and it notices a wider parent.
    expect(lead().style.getPropertyValue(HELD)).toBe(`calc(${WIDTHS[figure]! / 40}em / var(${SHARE}))`);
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
    resize(200);
    expect(shareOf(lead())).toBeLessThan(0.53);
    resize(900);
    expect(lead().style.getPropertyValue(SHARE)).toBe('');
    resize(ROOM);
    rerender(<Lead>R$ 45,00</Lead>);
    expect(lead().style.getPropertyValue(HELD)).toBe('');
  });

  it('comes back once a box that had no width gets one', () => {
    // At a share of 0 the line and the width it holds are both 0px: its box never grows again, so nobody is told.
    const drawn = (): void => {
      expect(lead().style.getPropertyValue(SHARE)).toBe('');
      expect(lead().style.getPropertyValue(HELD)).toBe('');
    };
    narrow(0);
    const { unmount } = render(<Lead>R$ 999.999.999,99</Lead>);
    drawn();
    resize(ROOM);
    const fitted = shareOf(lead());
    expect(fitted).toBeGreaterThan(ROOM / WIDTHS['R$ 999.999.999,99']! - 0.02);
    expect(fitted).toBeLessThan(1);
    resize(0);
    drawn();
    resize(ROOM);
    expect(shareOf(lead())).toBe(fitted);
    unmount();
    // A total that fits is not lost either.
    narrow(0);
    render(<Lead>R$ 45,00</Lead>);
    drawn();
  });

  it('never draws a line at no size at all, however much longer than its box', () => {
    narrow(1);
    render(<Lead>{ENDLESS}</Lead>);
    expect(shareOf(lead())).toBeGreaterThan(0);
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
    expect(watching.size).toBe(1);
    unmount();
    expect(watching.size).toBe(0);
    vi.stubGlobal('ResizeObserver', undefined);
    render(<Lead>R$ 999.999.999,99</Lead>);
    expect(shareOf(lead())).toBeLessThan(1);
  });

  describe('with the page fonts still on their way', () => {
    const arriving = () => {
      const loading = vi.fn<(loaded: () => void) => void>();
      const ready = new Promise<void>(loading);
      const frame = vi.fn((run: () => void) => { run(); return 1; });
      vi.stubGlobal('requestAnimationFrame', frame);
      Object.defineProperty(document, 'fonts', { configurable: true, value: { ready } });
      const arrive = async (): Promise<void> => {
        await act(async () => { loading.mock.calls[0]![0](); await ready; });
      };
      return { frame, arrive };
    };
    afterEach(() => {
      Reflect.deleteProperty(document, 'fonts');
    });

    it('measures again once they arrive, the box as it was', async () => {
      const { arrive } = arriving();
      render(<Lead>R$ 11.234.566,99</Lead>);
      const before = shareOf(lead());
      // A wider face, as a narrower room: the line has less of what it needs, and no box changed.
      narrow(200);
      expect(shareOf(lead())).toBe(before);
      await arrive();
      expect(shareOf(lead())).toBeLessThan(before);
    });

    it('measures nothing once it is gone', async () => {
      const { frame, arrive } = arriving();
      render(<Lead>R$ 45,00</Lead>).unmount();
      await arrive();
      expect(frame).not.toHaveBeenCalled();
    });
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
  expect(watching.size).toBe(0);
});

/** Never called: read by the type check alone. */
export const typed = (): React.ReactNode => (
  <>
    <Text fitLine>whole</Text>
    {/* @ts-expect-error a switch, not a size */}
    <Text fitLine={12}>whole</Text>
  </>
);
