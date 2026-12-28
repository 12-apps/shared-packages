import { render } from '@testing-library/react';
import * as React from 'react';
import { Platform } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { holdFrames } from './__tests__/frames';
import { usePageLock } from './page-lock.native';

/** THE PAGE UNDER AN OPEN LIST: in a browser its window stands still, and gets every style back as it was. */
const { body, documentElement: html } = document;

function List(): null {
  usePageLock();
  return null;
}

/** What a browser computes for `html`, in the words jsdom does not know. */
function computed(style: { overflowX?: string; overflowY?: string; scrollbarGutter?: string }): void {
  const real = window.getComputedStyle.bind(window);
  vi.stubGlobal('getComputedStyle', (element: Element) =>
    element === html ? { overflowX: 'visible', overflowY: 'visible', scrollbarGutter: 'auto', ...style } : real(element),
  );
}

/** From here on the window is this wide and its scrollbar takes `bar` of it; hiding the overflow gives that back, as in a browser. */
function barTakes(bar: number, windowWidth = 1000): void {
  const hidden = (): boolean => [html, body].some(({ style }) => style.overflowY === 'hidden');
  vi.stubGlobal('innerWidth', windowWidth);
  vi.spyOn(html, 'clientWidth', 'get').mockImplementation(() => windowWidth - (hidden() ? 0 : bar));
}

/** The sizes a scrollbar depends on, as the browser answers them from here on. */
function sized(sizes: { clientHeight?: number; scrollWidth?: number; scrollHeight?: number }): void {
  for (const [name, size] of Object.entries(sizes)) {
    vi.spyOn(html, name as keyof typeof sizes, 'get').mockReturnValue(size);
  }
}

/** A browser's visual viewport: its width is the prototype's to answer, the gutter of a hidden bar included. */
class Viewport extends EventTarget {
  /** Every width react-native-web is told of: it reads one on each `resize`. */
  readonly told: number[] = [];
  constructor(readonly scale = 1) {
    super();
  }
  get width(): number {
    return html.clientWidth / this.scale;
  }
  override dispatchEvent(event: Event): boolean {
    if (event.type === 'resize') this.told.push(this.width);
    return super.dispatchEvent(event);
  }
}

function viewportAt(scale = 1): Viewport {
  const viewport = new Viewport(scale);
  vi.stubGlobal('visualViewport', viewport);
  return viewport;
}

/** The inline value and priority of one property. */
const inline = (element: HTMLElement, name: string): string =>
  `${element.style.getPropertyValue(name)}!${element.style.getPropertyPriority(name)}`;

beforeEach(() => {
  computed({});
  barTakes(0);
});

afterEach(() => {
  html.removeAttribute('style');
  body.removeAttribute('style');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('usePageLock (native, in a browser): what it holds', () => {
  it("holds the body, over the page's own rules, and leaves the html alone", () => {
    render(<List />);
    expect(inline(body, 'overflow-x')).toBe('hidden!important');
    expect(inline(body, 'overflow-y')).toBe('hidden!important');
    expect(html.style.cssText).toBe('');
  });

  it.each([{ overflowX: 'hidden', overflowY: 'auto' }, { overflowY: 'scroll' }, { overflowX: 'clip' }])(
    'holds the html when it has an overflow of its own, %o',
    (style) => {
      computed(style);
      const { unmount } = render(<List />);
      expect(inline(html, 'overflow')).toBe('hidden!important');
      expect(body.style.cssText).toBe('');
      unmount();
      expect(html.style.cssText).toBe('');
    },
  );

  it('does nothing on a device', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    const frames = holdFrames();
    render(<List />);
    expect(body.style.cssText).toBe('');
    expect(frames.asked()).toBe(0);
  });
});

describe('usePageLock (native, in a browser): what it gives back', () => {
  it.each([
    'overflow: auto',
    'overflow-x: clip',
    'overflow-y: scroll !important',
    'overflow-x: hidden !important; overflow-y: auto',
    'color: red; overflow: scroll !important',
  ])('each side with its value and priority: %s', (style) => {
    body.setAttribute('style', style);
    const names = ['overflow', 'overflow-x', 'overflow-y', 'color'];
    const before = names.map((name) => inline(body, name));
    const { unmount } = render(<List />);
    expect(inline(body, 'overflow-y')).toBe('hidden!important');
    unmount();
    expect(names.map((name) => inline(body, name))).toEqual(before);
  });

  it('holds the body while open, and gives it back what it had', () => {
    barTakes(15);
    body.setAttribute('style', 'overflow: auto; padding-right: 4px');
    const { rerender, unmount } = render(<List />);
    rerender(<List />);
    expect(inline(body, 'overflow')).toBe('hidden!important');
    expect(body.style.paddingRight).toBe('4px');
    unmount();
    expect(body.style.overflow).toBe('auto');
    expect(body.style.paddingRight).toBe('4px');
  });

  it('gives the page back with the last of two lists, whichever closes first', () => {
    const first = render(<List />);
    const second = render(<List />);
    first.unmount();
    expect(inline(body, 'overflow')).toBe('hidden!important');
    second.unmount();
    expect(body.style.cssText).toBe('');
  });

  it('locks again after it was given back', () => {
    render(<List />).unmount();
    render(<List />);
    expect(inline(body, 'overflow')).toBe('hidden!important');
  });
});

describe('usePageLock (native, in a browser): the room of a scrollbar', () => {
  /** What the html is asked to set; jsdom may drop a property it does not know. */
  const gutters = (): unknown[][] =>
    vi.mocked(html.style.setProperty).mock.calls.filter(([name]) => name === 'scrollbar-gutter');

  beforeEach(() => {
    vi.spyOn(html.style, 'setProperty');
    vi.spyOn(html.style, 'removeProperty');
  });

  it('stays, as a gutter, until the list closes, and pads nothing', () => {
    barTakes(15);
    const { unmount } = render(<List />);
    expect(gutters()).toEqual([['scrollbar-gutter', 'stable', 'important']]);
    expect(html.style.padding + body.style.padding).toBe('');
    unmount();
    expect(html.style.removeProperty).toHaveBeenCalledWith('scrollbar-gutter');
    expect(gutters()).toHaveLength(1);
  });

  it('is not made where no scrollbar takes any', () => {
    render(<List />);
    expect(gutters()).toEqual([]);
  });

  it.each([{ scrollbarGutter: 'stable both-edges' }, { scrollbarGutter: undefined }])(
    'is left to a page that keeps it itself, and to a browser that cannot, %o',
    (style) => {
      computed(style);
      barTakes(15);
      render(<List />);
      expect(gutters()).toEqual([]);
    },
  );

  it.each([
    ['auto', 1, 985],
    ['stable', 1, 985],
    ['auto', 2, 492.5],
    [undefined, 1, 1000],
  ])('is not in the width react-native-web reads, while a gutter keeps it: %s at scale %i', (scrollbarGutter, scale, width) => {
    computed({ scrollbarGutter });
    barTakes(15);
    const viewport = viewportAt(scale);
    const { unmount } = render(<List />);
    expect(viewport.width).toBe(width);
    unmount();
    expect(viewport.width).toBe(985 / scale);
  });

  it('is not taken from a page wider than its screen, which a phone counts in `innerWidth`', () => {
    vi.stubGlobal('innerWidth', 1210);
    const viewport = viewportAt();
    render(<List />);
    expect(gutters()).toEqual([]);
    expect(viewport.width).toBe(1000);
  });
});

describe('usePageLock (native, in a browser): the window changes under the list', () => {
  beforeEach(() => sized({ clientHeight: 700, scrollWidth: 1000, scrollHeight: 2400 }));

  it('tells react-native-web the whole width when the bar went while the list was open', () => {
    barTakes(15);
    const viewport = viewportAt();
    const { unmount } = render(<List />);
    expect(viewport.told).toEqual([]);
    barTakes(0);
    unmount();
    expect(viewport.width).toBe(1000);
    expect(viewport.told).toEqual([1000]);
  });

  it('tells it nothing when the bar comes back with the page', () => {
    barTakes(15);
    const viewport = viewportAt();
    render(<List />).unmount();
    expect(viewport.told).toEqual([]);
  });

  it.each([
    ['window is taller', { clientHeight: 3000 }],
    ['content is shorter', { scrollHeight: 700 }],
    ['content is wider', { scrollWidth: 1600 }],
  ])('measures the bar again when the %s, and the page stays held', (_, next) => {
    const held = holdFrames();
    barTakes(15);
    const viewport = viewportAt();
    render(<List />);
    barTakes(0);
    sized(next);
    held.draw();
    expect([viewport.width, ...viewport.told]).toEqual([1000, 1000]);
    barTakes(12);
    sized({ scrollHeight: 5000 });
    held.draw();
    expect([viewport.width, ...viewport.told]).toEqual([988, 1000, 988]);
    expect(inline(body, 'overflow')).toBe('hidden!important');
  });

  it('measures it again when the window is wider', () => {
    const frames = holdFrames();
    barTakes(15);
    const viewport = viewportAt();
    render(<List />);
    barTakes(0, 1400);
    frames.draw();
    expect(viewport.width).toBe(1400);
  });

  it('does not touch the page on a frame where nothing changed size', () => {
    const frames = holdFrames();
    render(<List />);
    sized({ scrollHeight: 5000 });
    frames.draw();
    vi.spyOn(body.style, 'setProperty');
    frames.draw();
    frames.draw();
    expect(body.style.setProperty).not.toHaveBeenCalled();
  });

  it('is watched no more once the list closes', () => {
    const frames = holdFrames();
    const { unmount } = render(<List />);
    expect(frames.asked()).toBe(1);
    unmount();
    expect(frames.asked()).toBe(0);
    expect(body.style.cssText).toBe('');
  });
});
