import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Popover } from '../Popover';
import type { PopoverProps } from '../Popover.types';

/** `edgeGap`, `flip`, `fit` and `anchorX` on the web (FUT-9324). jsdom lays nothing out: every size is given here. */
const PAPER = { width: 200, height: 100 };
const anchorBox = { left: 50, top: 100, width: 40, height: 20 };
let sizeChanged: () => void = () => undefined;
let observed: Element[] = [];

beforeEach(() => {
  Object.assign(anchorBox, { left: 50, top: 100, width: 40, height: 20 });
  observed = [];
  vi.stubGlobal('innerWidth', 400);
  vi.stubGlobal('innerHeight', 600);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(tell: () => void) {
        sizeChanged = tell;
      }
      observe = (node: Element): void => void observed.push(node);
      disconnect = (): void => void (observed = []);
    },
  );
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(PAPER.width);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(PAPER.height);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const anchor = (): HTMLElement => {
  const element = document.createElement('button');
  element.getBoundingClientRect = () => anchorBox as DOMRect;
  return document.body.appendChild(element);
};

const DOWN = {
  anchorOrigin: { vertical: 'bottom', horizontal: 'left' },
  transformOrigin: { vertical: 'top', horizontal: 'left' },
  paperStyle: { marginTop: 10 },
} as const;

const open = (given: Partial<PopoverProps>) => {
  const anchorEl = anchor();
  const drawn = (more: Partial<PopoverProps> = {}) => (
    <Popover open anchorEl={anchorEl} {...DOWN} PaperProps={{ 'data-testid': 'paper' } as never} {...given} {...more}>
      <p>content</p>
    </Popover>
  );
  const { rerender } = render(drawn());
  return (more: Partial<PopoverProps>) => rerender(drawn(more));
};
const paper = (): HTMLElement => screen.getByTestId('paper');
const place = (): string[] => [paper().style.left, paper().style.top];
const maxHeight = (): string => getComputedStyle(paper()).maxHeight;

describe('Popover with none of the four', () => {
  it('draws as it always did: its corners, its margin, 16px from the edges, and nothing followed', () => {
    const listen = vi.spyOn(document, 'addEventListener');
    Object.assign(anchorBox, { top: 560 });
    open({});
    // 580 under the anchor; MUI holds it 16px from the foot of the window.
    expect(place()).toEqual(['50px', `${600 - 16 - PAPER.height}px`]);
    expect(getComputedStyle(paper()).marginTop).toBe('0.625rem');
    expect(maxHeight()).toBe('calc(100% - 32px)');
    expect(getComputedStyle(paper()).maxWidth).toBe('25rem');
    expect(listen.mock.calls.filter(([type]) => type === 'scroll')).toEqual([]);
    expect(observed).toEqual([]);
  });

  it('leaves `anchorReference="none"` where the caller put it', () => {
    open({ anchorReference: 'none', fit: true });
    expect(place()).toEqual(['', '']);
  });
});

describe('Popover edgeGap', () => {
  it('is the least distance to the edges, and under 16 caps the width and not the height', () => {
    Object.assign(anchorBox, { left: 390, top: 560 });
    open({ edgeGap: 8 });
    expect(place()).toEqual([`${400 - 8 - PAPER.width}px`, `${600 - 8 - PAPER.height}px`]);
    expect(maxHeight()).toBe('calc(100% - 2rem)');
    expect(getComputedStyle(paper()).maxWidth).toContain('calc(100% - 1rem)');
  });

  it('over 16 lowers the cap with it', () => {
    open({ edgeGap: 24 });
    expect(maxHeight()).toBe('calc(100% - 3rem)');
  });
});

describe('Popover flip', () => {
  it('opens under an anchor in the upper half, its gap in the place and not in a margin', () => {
    open({ flip: true });
    expect(place()).toEqual(['50px', '130px']);
    expect(getComputedStyle(paper()).marginTop).not.toBe('0.625rem');
  });

  it('opens over an anchor in the lower half, the gap mirrored', () => {
    Object.assign(anchorBox, { top: 300 });
    open({ flip: true });
    expect(place()).toEqual(['50px', `${300 - 10 - PAPER.height}px`]);
  });
});

describe('Popover fit', () => {
  it('keeps the content to the room on its side, its border outside', () => {
    open({ fit: true, edgeGap: 8 });
    expect(maxHeight()).toContain(`${600 - 8 - 130 + 2}px`);
  });

  it('scrolls the content and not the paper, whose own scrollbar would square its corners', () => {
    const again = open({ fit: true });
    const content = (): CSSStyleDeclaration => getComputedStyle(screen.getByText('content'));
    expect(getComputedStyle(paper()).boxSizing).toBe('border-box');
    expect(getComputedStyle(paper()).display).toBe('flex');
    expect(content().overflowY).toBe('auto');
    expect(content().minHeight).toBe('0');
    again({ fit: false });
    expect(content().overflowY).not.toBe('auto');
  });

  it('keeps 16px from the edge where no gap is asked', () => {
    open({ fit: true });
    expect(maxHeight()).toContain(`${600 - 16 - 130 + 2}px`);
  });

  it('draws no border to add to a bare paper', () => {
    open({ fit: true, edgeGap: 8, variant: 'bare' });
    expect(maxHeight()).toContain(`${600 - 8 - 130}px`);
  });

  it('with `from`, keeps to the room only when there is at least so much', () => {
    const again = open({ fit: { from: 462 }, edgeGap: 8 });
    expect(maxHeight()).toContain('464px');
    again({ fit: { from: 463 } });
    expect(maxHeight()).toBe('calc(100% - 2rem)');
  });
});

describe('Popover anchorX', () => {
  it('holds the corner to the x it answers', () => {
    open({ anchorX: () => 90 });
    expect(place()).toEqual(['90px', '130px']);
  });

  it('falls back to the edge of the anchor on null', () => {
    open({ anchorX: () => null, anchorOrigin: { vertical: 'bottom', horizontal: 'right' } });
    expect(place()).toEqual(['90px', '130px']);
  });
});

describe('a placed Popover keeps what every Popover has', () => {
  it('its cap, the lengths and the corner of `paperStyle`, and a column for what scrolls in it', () => {
    open({ fit: true, edgeGap: 8, maxWidth: 320, paperStyle: { ...DOWN.paperStyle, maxWidth: '50%', maxHeight: 120, borderRadius: 20 } });
    const style = getComputedStyle(paper());
    expect(style.maxWidth).toBe('min(calc(100% - 1rem), 20rem, 50%)');
    expect(style.maxHeight).toBe(`min(calc(100% - 2rem), 7.5rem, ${600 - 8 - 130 + 2}px)`);
    expect([style.borderRadius, style.flexDirection]).toEqual(['1.25rem', 'column']);
  });

  it('its ref and its test id', () => {
    const ref = React.createRef<HTMLDivElement>();
    open({ fit: true, dataTestId: 'placed', ref } as Partial<PopoverProps>);
    expect(screen.getByTestId('placed')).toBe(ref.current);
  });
});

describe('a placed Popover follows', () => {
  it('the window, a scroll of the page, and the size of the anchor and of the paper', () => {
    const anchorX = vi.fn(() => 20);
    open({ anchorX });
    expect(observed).toHaveLength(2);
    const moved = (x: number, tell: () => void): void => {
      anchorX.mockReturnValue(x);
      act(tell);
      expect(paper().style.left).toBe(`${x}px`);
    };
    moved(30, () => void fireEvent(window, new Event('resize')));
    moved(40, () => void fireEvent.scroll(document));
    moved(50, () => sizeChanged());
  });

  it('nothing of a scroll inside itself', () => {
    const anchorX = vi.fn(() => 20);
    open({ anchorX });
    anchorX.mockClear();
    fireEvent.scroll(screen.getByText('content'));
    expect(anchorX).not.toHaveBeenCalled();
  });

  it('nothing before it opens, and lets go of all it listened to when it closes', () => {
    const heard = vi.spyOn(window, 'addEventListener');
    const left = vi.spyOn(window, 'removeEventListener');
    const resizes = (spy: typeof heard | typeof left): unknown[] => spy.mock.calls.filter(([type]) => type === 'resize').map(([, tell]) => tell);
    const again = open({ open: false, fit: true });
    expect([resizes(heard), observed]).toEqual([[], []]);
    again({ open: true });
    const taken = resizes(heard);
    expect(taken).not.toEqual([]);
    again({ open: false });
    expect(taken.filter((tell) => !resizes(left).includes(tell))).toEqual([]);
    expect(observed).toEqual([]);
  });

  it('nothing once closed: it fades where it was', () => {
    const again = open({ fit: true, edgeGap: 8 });
    const before = maxHeight();
    again({ open: false, anchorEl: null });
    expect(maxHeight()).toBe(before);
    expect(place()).toEqual(['50px', '130px']);
  });
});

describe('a nonModal Popover', () => {
  it('reads none of the four', () => {
    const anchorX = vi.fn(() => 90);
    const said = vi.spyOn(console, 'error');
    open({ nonModal: true, anchorX, flip: true, fit: true, edgeGap: 8 });
    expect(anchorX).not.toHaveBeenCalled();
    expect(maxHeight()).toBe('calc(100vh - 2rem)');
    expect(said).not.toHaveBeenCalled();
  });

  it.each([
    ['bare', 'none'],
    ['raised', '10px'],
  ] as const)('wears the %s look', (variant, shadow) => {
    open({ nonModal: true, variant });
    expect(getComputedStyle(paper()).boxShadow).toContain(shadow === 'none' ? 'none' : '1.75rem');
  });
});
