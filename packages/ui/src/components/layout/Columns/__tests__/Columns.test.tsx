import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Columns } from '../Columns';
import { columnCells, columnShares, columnsTemplate, isColumnsWide } from '../Columns.metrics';

describe('Columns metrics', () => {
  it('turns at the threshold itself: below is one column, from it up the columns', () => {
    expect(isColumnsWide(759, 760)).toBe(false);
    expect(isColumnsWide(760, 760)).toBe(true);
    expect(isColumnsWide(390, 760)).toBe(false);
    expect(isColumnsWide(1280, 760)).toBe(true);
  });

  it('writes the fractions as minmax(0, …fr) tracks, a bad share as 1', () => {
    expect(columnsTemplate([3, 2])).toBe('minmax(0, 3fr) minmax(0, 2fr)');
    expect(columnsTemplate([1, 1])).toBe('minmax(0, 1fr) minmax(0, 1fr)');
    expect(columnShares([0, -1, Number.NaN, 2])).toEqual([1, 1, 1, 2]);
    expect(columnShares([])).toEqual([1]);
  });

  it('sizes native cells in percent of the box and a grow, never px', () => {
    // (1280 - 16) / 1280 = 98.75% of the line, split 3:2; each basis 0.5% under its column, capped a hair over.
    expect(columnCells(1280, [3, 2], 16)).toEqual([
      { flexBasis: '58.95%', flexGrow: 3, maxWidth: '59.251%' },
      { flexBasis: '39.3%', flexGrow: 2, maxWidth: '39.501%' },
    ]);
    expect(columnCells(1000, [1, 1, 1], 10).map((cell) => cell.flexBasis)).toEqual(['32.5%', '32.5%', '32.5%']);
    expect(columnCells(10, [1, 1], 16)).toEqual([
      { flexBasis: '0%', flexGrow: 1, maxWidth: '0.001%' },
      { flexBasis: '0%', flexGrow: 1, maxWidth: '0.001%' },
    ]);
  });

  it('leaves a full row room for its gaps at a measure a px off either way, and none for one more cell', () => {
    for (const measured of [400, 760, 1279, 1280, 1920]) {
      const bases = columnCells(measured, [3, 2], 16).map((cell) => Number.parseFloat(cell.flexBasis) / 100);
      for (const actual of [measured - 0.5, measured + 0.5]) {
        const row = bases.reduce((sum, basis) => sum + basis * actual, 0) + 16;
        expect(row).toBeLessThanOrEqual(actual);
        // A third child, column 1 again, does not fit on that line: it wraps.
        expect(row + 16 + (bases[0] ?? 0) * actual).toBeGreaterThan(actual);
      }
    }
  });
});

/**
 * jsdom lays nothing out, so the box's width is supplied: a ResizeObserver the
 * test can fire, and the box's own `getBoundingClientRect`. The browser proof,
 * in a centred, a `maxWidth` and a row parent, is the harness's
 * `ui-layout-pieces` spec and the `Columns/Tests` stories.
 */
const resize: { notify?: () => void } = {};

class BoxObserver {
  constructor(notify: () => void) {
    resize.notify = notify;
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

/** The box resized to `width`, as the browser reports it to the observer. */
function resizeTo(element: HTMLElement, width: number): void {
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({ width } as DOMRect);
  act(() => resize.notify?.());
}

/** The box measures in a layout effect; a width set before render is read there. */
function renderAt(width: number, ui: React.ReactElement) {
  const spy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width } as DOMRect);
  const result = render(ui);
  spy.mockRestore();
  return result;
}

/**
 * What emotion declared for the box's own classes. jsdom's computed style
 * drops grid and flex-item properties, so `toHaveStyle` on them would pass
 * against nothing; the rule text is what the browser gets.
 */
function declared(element: HTMLElement): string {
  const rules = Array.from(document.querySelectorAll('style')).flatMap((node) => (node.textContent ?? '').split('}'));
  return Array.from(element.classList)
    .flatMap((name) => rules.filter((rule) => rule.includes(`.${name}{`) || rule.includes(`.${name} {`)))
    .join('}');
}

const template = (element: HTMLElement) => /grid-template-columns:([^;}]+)/.exec(declared(element))?.[1];

const twoColumns = (
  <Columns columns={[3, 2]} from={760} gap={2} align="start" dataTestId="cols">
    <div>a</div>
    <div>b</div>
  </Columns>
);

describe('Columns (web)', () => {
  beforeEach(() => vi.stubGlobal('ResizeObserver', BoxObserver));
  afterEach(() => vi.unstubAllGlobals());

  it('is one column below `from` (390), filling its parent as the native box does', () => {
    renderAt(390, twoColumns);
    const css = declared(screen.getByTestId('cols'));
    for (const rule of [
      'display:grid',
      'grid-template-columns:minmax(0, 1fr)',
      'gap:16px',
      'align-items:start',
      'width:100%',
      'flex-shrink:1',
      'min-width:0',
    ]) {
      expect(css).toContain(rule);
    }
  });

  it('is in its fractions from `from` (1280) on its first paint', () => {
    renderAt(1280, twoColumns);
    expect(template(screen.getByTestId('cols'))).toBe('minmax(0, 3fr) minmax(0, 2fr)');
  });

  it('follows its own box across the threshold, 760 -> 759', () => {
    renderAt(760, twoColumns);
    const box = screen.getByTestId('cols');
    expect(template(box)).toBe('minmax(0, 3fr) minmax(0, 2fr)');
    resizeTo(box, 759);
    expect(template(box)).toBe('minmax(0, 1fr)');
  });

  it('reads `from` through rem, so a larger base font raises the threshold', () => {
    const computed = window.getComputedStyle.bind(window);
    const rootFont = vi
      .spyOn(window, 'getComputedStyle')
      .mockImplementation((element, pseudo) =>
        element === document.documentElement ? ({ fontSize: '20px' } as CSSStyleDeclaration) : computed(element, pseudo),
      );
    renderAt(900, twoColumns);
    rootFont.mockRestore();
    // 760px at MUI's 16px root is 47.5rem, which is 950px at a 20px root.
    expect(template(screen.getByTestId('cols'))).toBe('minmax(0, 1fr)');
  });

  it('keeps a child mounted when a sibling before it goes', () => {
    const onMount = vi.fn();
    function Field() {
      React.useEffect(onMount, []);
      const [value, setValue] = React.useState('initial');
      return <input data-testid="field" value={value} onChange={(event) => setValue(event.target.value)} />;
    }
    const ui = (banner: boolean) => (
      <Columns columns={[1, 1]} from={760} dataTestId="cols">
        {banner ? <div>banner</div> : null}
        <Field />
      </Columns>
    );
    const { rerender } = renderAt(1280, ui(true));
    fireEvent.change(screen.getByTestId('field'), { target: { value: 'typed' } });
    rerender(ui(false));
    expect((screen.getByTestId('field') as HTMLInputElement).value).toBe('typed');
    expect(onMount).toHaveBeenCalledTimes(1);
  });
});
