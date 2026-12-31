import { act, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Button } from '../../../form/Button/Button';
import { ChoiceRow } from '../ChoiceRow';

/** `mainFirst` (FUT-7257), web half. As in `ChoiceRow.one-line.test.tsx`, the browser's answers are supplied. */
const freshBrowser = () => ({
  room: 1000,
  widths: { Main: 200, Other: 80, Third: 50 } as Record<string, number>,
  resize: () => {},
  watched: [] as Element[],
});
const browser = freshBrowser();

class RowObserver {
  constructor(notify: () => void) {
    browser.resize = notify;
  }
  observe(element: Element): void {
    browser.watched.push(element);
  }
  unobserve(): void {}
  disconnect(): void {
    browser.watched = [];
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

/** The room the row is first drawn in, and its labels' widths. */
const startAt = (room: number, widths = browser.widths): void => {
  Object.assign(browser, { room, widths });
};

const row = () => screen.getByTestId('row');
const order = () => Array.from(row().children, (option) => option.textContent);
const columns = () => window.getComputedStyle(row()).gridTemplateColumns;

const choices = (labels: string[], props: Partial<React.ComponentProps<typeof ChoiceRow>> = {}) => (
  <ChoiceRow dataTestId="row" mainFirst {...props}>
    {labels.map((label) => (
      <Button key={label} dataTestId={label}>
        {label}
      </Button>
    ))}
  </ChoiceRow>
);

describe('ChoiceRow mainFirst (web), measured', () => {
  beforeEach(() => {
    Object.assign(browser, freshBrowser());
    supplyLayout();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('fits by the labels together: the main one last on the line, taking the rest; first when stacked', () => {
    // 80 + 8 + 200: two columns of the widest would need 408.
    startAt(288);
    render(choices(['Main', 'Other']));
    expect(columns()).toBe('repeat(1, max-content) minmax(0, 1fr)');
    expect(order()).toEqual(['Other', 'Main']);
    expect(row()).toHaveAttribute('data-layout', 'line');
    expect(screen.getByTestId('Main')).toHaveStyle({ whiteSpace: 'nowrap' });

    resizeTo(287);
    expect(columns()).toBe('minmax(0, 1fr)');
    expect(order()).toEqual(['Main', 'Other']);
    expect(row()).toHaveAttribute('data-layout', 'stack');
  });

  it('puts three on one line, or all in the stack', () => {
    startAt(80 + 50 + 200 + 16);
    render(choices(['Main', 'Other', 'Third']));
    expect(columns()).toBe('repeat(2, max-content) minmax(0, 1fr)');
    expect(order()).toEqual(['Third', 'Other', 'Main']);
    resizeTo(browser.room - 1);
    expect(order()).toEqual(['Main', 'Other', 'Third']);
  });

  it('keeps each option mounted as the order turns', () => {
    render(choices(['Main', 'Other']));
    const main = screen.getByTestId('Main');
    resizeTo(100);
    expect(screen.getByTestId('Main')).toBe(main);
  });

  it('watches the options and what they hold, which larger text widens while the row stays as wide', () => {
    const { rerender } = render(
      <ChoiceRow dataTestId="row" mainFirst>
        <Button dataTestId="Main"><span data-testid="held">Main</span></Button>
        <Button dataTestId="Other">Other</Button>
      </ChoiceRow>,
    );
    expect(browser.watched).toEqual(expect.arrayContaining([row(), screen.getByTestId('Main'), screen.getByTestId('Other'), screen.getByTestId('held')]));
    startAt(1000, { Main: 700, Other: 400 });
    resizeTo(1000);
    expect(row()).toHaveAttribute('data-layout', 'stack');

    rerender(choices(['Main', 'New']));
    expect(browser.watched).toContain(screen.getByTestId('New'));
  });

  it('without it, says no layout and watches only the row', () => {
    render(choices(['Main', 'Other'], { mainFirst: false }));
    expect(row()).not.toHaveAttribute('data-layout');
    expect(order()).toEqual(['Main', 'Other']);
    expect(browser.watched).toEqual([row()]);
  });
});

describe('ChoiceRow mainFirst (web), no measured styles', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('stacks, the main one on top, where nothing can measure', () => {
    render(choices(['Main', 'Other']));
    expect(columns()).toBe('minmax(0, 1fr)');
    expect(order()).toEqual(['Main', 'Other']);
    expect(row()).toHaveAttribute('data-layout', 'stack');
  });

  it('reads the boxes where the computed styles resolve to no px', () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(320);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 100 } as DOMRect);
    render(choices(['Main', 'Other']));
    expect(order()).toEqual(['Other', 'Main']);
    expect(row()).toHaveAttribute('data-layout', 'line');
  });

  it('a lone option takes the row', () => {
    render(choices(['Main']));
    expect(columns()).toBe('minmax(0, 1fr)');
    expect(row()).toHaveAttribute('data-layout', 'stack');
  });
});
