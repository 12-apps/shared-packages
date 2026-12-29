import { act, render, screen } from '@testing-library/react';
import * as React from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Button } from '../../../form/Button/Button';
import { ChoiceRow } from '../ChoiceRow';
import { EQUAL_COLUMNS, equalColumns } from '../ChoiceRow.measure';
import { choiceRowMaxWidth, fitsSideBySide } from '../ChoiceRow.metrics';

/**
 * As in `ChoiceRow.test.tsx`, the browser's answers are supplied: the row's
 * width, and each option's one-line width by its own text. The painted proof
 * is the `Layout/ChoiceRow/Tests` story.
 */
const browser = { room: 0, widths: {} as Record<string, number>, resize: () => {}, live: new Set<object>() };

class RowObserver {
  constructor(notify: () => void) {
    browser.resize = notify;
  }
  observe(): void {
    browser.live.add(this);
  }
  unobserve(): void {}
  disconnect(): void {
    browser.live.delete(this);
  }
}

/** Mutations are not delivered here: only who still listens for them counts. */
class TextObserver extends RowObserver {
  constructor() {
    super(browser.resize);
  }
  takeRecords(): MutationRecord[] {
    return [];
  }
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
          return Array.from(row.children, (option) => `${browser.widths[option.textContent ?? ''] ?? 100}px`).join(' ');
        }
        const value: unknown = Reflect.get(target, name, target);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
  });
}

function resizeTo(room: number): void {
  browser.room = room;
  act(() => browser.resize());
}

function renderIn(room: number, ui: React.ReactElement): ReturnType<typeof render> {
  browser.room = room;
  return render(ui);
}

const row = () => screen.getByTestId('row');
const columns = () => window.getComputedStyle(row()).gridTemplateColumns;
const ONE_COLUMN = 'minmax(0, 1fr)';
const LABELS = ['A', 'B', 'C', 'D', 'E', 'F'];

const choices = (labels: string[], props: Partial<React.ComponentProps<typeof ChoiceRow>> = { oneLineWhenAllFit: true }) => (
  <ChoiceRow dataTestId="row" {...props}>
    {labels.map((label) => (
      <Button key={label} dataTestId={label}>
        {label}
      </Button>
    ))}
  </ChoiceRow>
);

describe('ChoiceRow oneLineWhenAllFit (web), measured', () => {
  beforeEach(() => {
    browser.room = 1000;
    browser.widths = { wide: 180 };
    browser.live = new Set();
    supplyLayout();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each([3, 4, 5, 6])('puts %i that all fit in as many equal columns, and stacks them all one px short', (count) => {
    const room = count * 100 + (count - 1) * 8;
    renderIn(room, choices(LABELS.slice(0, count)));
    expect(columns()).toBe(equalColumns(count));
    expect(screen.getByTestId('A')).toHaveStyle({ whiteSpace: 'nowrap' });
    resizeTo(room - 1);
    expect(columns()).toBe(ONE_COLUMN);
    expect(screen.getByTestId('A')).not.toHaveStyle({ whiteSpace: 'nowrap' });
  });

  it('stacks them all for one label wider than its column, though together they would fit', () => {
    renderIn(500, choices(['A', 'B', 'wide']));
    expect(columns()).toBe(ONE_COLUMN);
    expect(screen.getByTestId('wide')).toHaveStyle({ overflowWrap: 'anywhere' });
  });

  it('counts its columns again when an option comes or goes', () => {
    const { rerender } = renderIn(320, choices(['A', 'B', 'C']));
    expect(columns()).toBe(equalColumns(3));
    rerender(choices(['A', 'B', 'C', 'D']));
    expect(columns()).toBe(ONE_COLUMN);
    rerender(choices(['A', 'B']));
    expect(columns()).toBe(EQUAL_COLUMNS);
    rerender(choices(['A']));
    expect(columns()).toBe(ONE_COLUMN);
  });

  it('follows a resize by the columns it has now, not the ones it was first drawn with', () => {
    const { rerender } = renderIn(1000, choices(['A', 'B']));
    rerender(choices(LABELS));
    expect(columns()).toBe(equalColumns(6));
    // Room for two, not for six.
    resizeTo(500);
    expect(columns()).toBe(ONE_COLUMN);
    resizeTo(1000);
    expect(columns()).toBe(equalColumns(6));
  });

  it('leaves nothing listening for a count it no longer has, nor once it is gone', () => {
    vi.stubGlobal('MutationObserver', TextObserver);
    const { rerender, unmount } = render(choices(['A', 'B']));
    const first = [...browser.live];
    // The row's size and its text.
    expect(first).toHaveLength(2);
    rerender(choices(['A', 'B', 'C']));
    expect(browser.live.size).toBe(2);
    expect(first.filter((observer) => browser.live.has(observer))).toEqual([]);
    rerender(choices(['A']));
    expect(browser.live.size).toBe(0);
    rerender(choices(['A', 'B']));
    expect(browser.live.size).toBe(2);
    unmount();
    expect(browser.live.size).toBe(0);
  });

  it.each([
    ['three without the prop', ['A', 'B', 'C'], {}],
    ['one', ['A'], { oneLineWhenAllFit: true }],
  ])('never measures or watches %s, which only stacks', (_case, labels, props) => {
    vi.stubGlobal('MutationObserver', TextObserver);
    const { rerender } = render(choices(labels, props));
    rerender(choices(labels, props));
    expect(vi.mocked(window.getComputedStyle).mock.calls.filter(([element]) => element === row())).toEqual([]);
    expect(browser.live.size).toBe(0);
  });

  it('stacks three without the prop, whatever the room', () => {
    render(choices(['A', 'B', 'C'], {}));
    expect(columns()).toBe(ONE_COLUMN);
  });
});

describe('ChoiceRow oneLineWhenAllFit (web), nothing to measure', () => {
  it('stacks three, where no label is cut, and keeps two side by side', () => {
    const { rerender } = render(choices(['A', 'B', 'C']));
    expect(columns()).toBe(ONE_COLUMN);
    rerender(choices(['A', 'B']));
    expect(columns()).toBe(EQUAL_COLUMNS);
  });

  it('renders on a server with no warning', () => {
    const warned = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(renderToString(choices(['A', 'B', 'C']))).toContain('data-testid="row"');
    expect(warned).not.toHaveBeenCalled();
    warned.mockRestore();
  });

  it('is capped at maxWidth like two, since it can be a line', () => {
    render(choices(['A', 'B', 'C'], { oneLineWhenAllFit: true, maxWidth: 900 }));
    expect(row()).toHaveStyle({ maxWidth: '56.25rem' });
    expect([1, 2, 3].map((count) => choiceRowMaxWidth(count, 900, count))).toEqual([450, 900, 900]);
  });

  it('counts a gap between every two columns', () => {
    expect(fitsSideBySide(100, 8, 316, 3)).toBe(true);
    expect(fitsSideBySide(100, 8, 315, 3)).toBe(false);
  });
});
