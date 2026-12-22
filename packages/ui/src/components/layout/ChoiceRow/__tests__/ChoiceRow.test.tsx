import { act, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Button } from '../../../form/Button/Button';
import { ChoiceRow } from '../ChoiceRow';
import { EQUAL_COLUMNS } from '../ChoiceRow.measure';
import { choiceRowMaxWidth, fitsSideBySide } from '../ChoiceRow.metrics';

/**
 * jsdom lays nothing out, so the browser's answers are supplied: the row's
 * width, and each option's one-line width by its own text while the row asks
 * for `max-content`. The painted proof is the `Layout/ChoiceRow/Tests` story.
 */
const browser = { room: 400, widths: {} as Record<string, number>, heldAt: '', resize: () => {} };

function resizeTo(room: number): void {
  browser.room = room;
  act(() => browser.resize());
}

/** The page's own font arrives: the same labels, other widths. */
function loadFont(fonts: EventTarget, widths: Record<string, number>): void {
  browser.widths = widths;
  act(() => void fonts.dispatchEvent(new Event('loadingdone')));
}

class RowObserver {
  constructor(notify: () => void) {
    browser.resize = notify;
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

function supplyLayout(): void {
  const real = window.getComputedStyle.bind(window);
  vi.stubGlobal('ResizeObserver', RowObserver);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
    const style = real(element, pseudo);
    const row = element as HTMLElement;
    if (row.dataset.testid !== 'row') return style;
    return new Proxy(style, {
      get(target, name) {
        if (name === 'width') return `${browser.room}px`;
        if (name === 'height') return '40px';
        if (name === 'columnGap') return '8px';
        if (name === 'gridTemplateColumns' && row.style.gridTemplateColumns.includes('max-content')) {
          browser.heldAt = row.style.minHeight;
          return Array.from(row.children, (option) => `${browser.widths[option.textContent ?? ''] ?? 0}px`).join(' ');
        }
        const value: unknown = Reflect.get(target, name, target);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
  });
}

const row = () => screen.getByTestId('row');
/** The row's own stylesheet rule, read past the supplied layout. */
const columns = () => row().ownerDocument.defaultView?.getComputedStyle(row()).gridTemplateColumns;
const ONE_COLUMN = 'minmax(0, 1fr)';

const two = (first = 'A', second = 'B') => (
  <ChoiceRow dataTestId="row">
    <Button dataTestId="a">{first}</Button>
    <Button dataTestId="b">{second}</Button>
  </ChoiceRow>
);

describe('ChoiceRow decision', () => {
  it('fits up to the grain of a browser over the row, and no more: a quarter px off a column cuts a label', () => {
    expect(fitsSideBySide(100, 8, 208)).toBe(true);
    expect(fitsSideBySide(100, 8, 208 - 1 / 32)).toBe(true);
    expect(fitsSideBySide(100, 8, 207.95)).toBe(false);
  });

  it('caps two at maxWidth, one at half of it, three at nothing', () => {
    expect([1, 2, 3].map((count) => choiceRowMaxWidth(count, 900))).toEqual([450, 900, undefined]);
    expect(choiceRowMaxWidth(2, undefined)).toBeUndefined();
  });
});

describe('ChoiceRow (web), measured', () => {
  beforeEach(() => {
    browser.room = 400;
    browser.widths = { A: 100, B: 196, wide: 197 };
    supplyLayout();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('puts two that fit in two equal columns, each on one line', () => {
    render(two());
    expect(columns()).toBe(EQUAL_COLUMNS);
    expect(screen.getByTestId('a')).toHaveStyle({ whiteSpace: 'nowrap' });
  });

  it('stacks both when the widest does not fit half of the row, and leaves no measuring style behind', () => {
    render(two('A', 'wide'));
    expect(columns()).toBe(ONE_COLUMN);
    expect(screen.getByTestId('b')).not.toHaveStyle({ whiteSpace: 'nowrap' });
    expect(row().getAttribute('style') ?? '').toBe('');
  });

  it('keeps its height while it measures, so a page scrolled to its end does not jump', () => {
    browser.widths = { A: 100, B: 197 };
    render(two());
    expect(browser.heldAt).toBe('40px');
    expect(row().style.minHeight).toBe('');
  });

  it('follows the row resized both ways', () => {
    render(two());
    resizeTo(300);
    expect(columns()).toBe(ONE_COLUMN);
    resizeTo(400);
    expect(columns()).toBe(EQUAL_COLUMNS);
  });

  it('measures a changed label again in the same render', () => {
    const { rerender } = render(two());
    rerender(two('A', 'wide'));
    expect(columns()).toBe(ONE_COLUMN);
    rerender(two());
    expect(columns()).toBe(EQUAL_COLUMNS);
  });

  it('measures an option that changed its own text, with no render of the row', async () => {
    render(two());
    await act(async () => {
      screen.getByTestId('b').textContent = 'wide';
      await Promise.resolve();
    });
    expect(columns()).toBe(ONE_COLUMN);
  });

  it('measures again when a late web font arrives, and stops listening when it leaves', () => {
    const fonts = new EventTarget();
    Object.defineProperty(document, 'fonts', { value: fonts, configurable: true });
    try {
      const { unmount } = render(two());
      expect(columns()).toBe(EQUAL_COLUMNS);
      loadFont(fonts, { A: 100, B: 197 });
      expect(columns()).toBe(ONE_COLUMN);

      const removed = vi.spyOn(fonts, 'removeEventListener');
      unmount();
      expect(removed).toHaveBeenCalledWith('loadingdone', expect.any(Function));
    } finally {
      Reflect.deleteProperty(document, 'fonts');
    }
  });

  it('keeps the options mounted when it stacks', () => {
    render(two());
    const before = screen.getByTestId('a');
    resizeTo(300);
    expect(screen.getByTestId('a')).toBe(before);
  });
});

describe('ChoiceRow (web), nothing to measure', () => {
  it('sits two side by side', () => {
    render(two());
    expect(row()).toHaveStyle({ display: 'grid', width: '100%', gridTemplateColumns: EQUAL_COLUMNS, gap: '8px' });
  });

  it('draws one across the row, up to half of maxWidth', () => {
    render(
      <ChoiceRow dataTestId="row" maxWidth={900}>
        <Button>A</Button>
      </ChoiceRow>,
    );
    expect(row()).toHaveStyle({ gridTemplateColumns: ONE_COLUMN, maxWidth: '28.125rem' });
  });

  it('caps two at maxWidth, and one or two at nothing without it', () => {
    const { rerender } = render(<ChoiceRow dataTestId="row" maxWidth={900}><i /><i /></ChoiceRow>);
    expect(row()).toHaveStyle({ maxWidth: '56.25rem' });
    rerender(<ChoiceRow dataTestId="row"><i /></ChoiceRow>);
    expect(window.getComputedStyle(row()).maxWidth).toBe('');
  });

  it('always stacks three, whatever maxWidth says, a Fragment counted by its children', () => {
    render(
      <ChoiceRow dataTestId="row" maxWidth={900} gap={2}>
        <Button>A</Button>
        <>
          <Button>B</Button>
          <Button>C</Button>
        </>
      </ChoiceRow>,
    );
    expect(row()).toHaveStyle({ gridTemplateColumns: ONE_COLUMN, gap: '16px' });
    expect(window.getComputedStyle(row()).maxWidth).toBe('');
    expect(row().children).toHaveLength(3);
  });

  it('renders nothing for no option, null and false not counted', () => {
    const { container, rerender } = render(<ChoiceRow label="Q" />);
    expect(container).toBeEmptyDOMElement();
    rerender(<ChoiceRow label="Q">{null}{false}</ChoiceRow>);
    expect(container).toBeEmptyDOMElement();
    rerender(<ChoiceRow dataTestId="row">{null}<Button>A</Button>{false}</ChoiceRow>);
    expect(row()).toHaveStyle({ gridTemplateColumns: ONE_COLUMN });
  });

  it('is a group only when it is named', () => {
    const { rerender } = render(<ChoiceRow label="Quando?"><i /></ChoiceRow>);
    expect(screen.getByRole('group', { name: 'Quando?' })).toBeInTheDocument();
    rerender(<ChoiceRow dataTestId="row"><i /></ChoiceRow>);
    expect(screen.queryAllByRole('group')).toHaveLength(0);
  });
});

/** FUT-7302's screens and their specs read exactly this off the row they drop their own for. */
describe('ChoiceRow (web), what card-terminal reads', () => {
  it('finds each option once, both in one parent, which carries data-choices', () => {
    render(
      <ChoiceRow label="Como cobrar?" dataTestId="choices" data-choices={2}>
        <Button dataTestId="charge">Cobrar</Button>
        <Button dataTestId="later">Depois</Button>
      </ChoiceRow>,
    );
    const group = screen.getByTestId('choices');
    expect(screen.getAllByTestId('charge')).toHaveLength(1);
    expect(screen.getAllByTestId('later')).toHaveLength(1);
    expect(screen.getByTestId('charge').parentElement).toBe(group);
    expect(screen.getByTestId('later').parentElement).toBe(group);
    expect(group).toHaveAttribute('data-choices', '2');
    expect(screen.getAllByText('Cobrar')).toHaveLength(1);
  });
});
