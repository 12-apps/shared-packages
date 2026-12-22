import { render } from '@testing-library/react';
import * as React from 'react';
import { Platform } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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

/** A window this much wider than the page in it: the room of a scrollbar. */
function scrollbarOf(width: number): void {
  vi.spyOn(html, 'clientWidth', 'get').mockReturnValue(1000 - width);
}

/** A browser's visual viewport: its width is the prototype's to answer, the gutter of a hidden bar included. */
class Viewport {
  constructor(
    private readonly drawn: number,
    readonly scale: number,
  ) {}
  get width(): number {
    return this.drawn;
  }
}

/** The inline value and priority of one property. */
const inline = (element: HTMLElement, name: string): string =>
  `${element.style.getPropertyValue(name)}!${element.style.getPropertyPriority(name)}`;

beforeEach(() => {
  vi.stubGlobal('innerWidth', 1000);
  computed({});
  scrollbarOf(0);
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
    render(<List />);
    expect(body.style.cssText).toBe('');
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
    scrollbarOf(15);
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
      scrollbarOf(15);
      render(<List />);
      expect(gutters()).toEqual([]);
    },
  );

  it.each([
    ['auto', 1, 985],
    ['stable', 1, 985],
    ['auto', 2, 992.5],
    [undefined, 1, 1000],
  ])('is not in the width react-native-web reads, while a gutter keeps it: %s at scale %i', (scrollbarGutter, scale, width) => {
    computed({ scrollbarGutter });
    scrollbarOf(15);
    const viewport = new Viewport(1000, scale);
    vi.stubGlobal('visualViewport', viewport);
    const { unmount } = render(<List />);
    expect(viewport.width).toBe(width);
    unmount();
    expect(viewport.width).toBe(1000);
  });
});
