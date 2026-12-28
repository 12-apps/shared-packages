import { describe, expect, it, vi } from 'vitest';

import type { AnchorRect } from './anchor-placement';
import { isInView, partInView } from './box-in-view.native';

const WINDOW = { width: 320, height: 640 };
const box = (x: number, y: number, width: number, height: number): AnchorRect => ({ x, y, width, height });

/** Views as React Native 0.82 hands them over: each knows the one around it. */
class Node {
  getInnerViewRef?: () => null;
  constructor(readonly rect: AnchorRect, readonly parentNode: Node | null = null, scrolls = false) {
    if (scrolls) this.getInnerViewRef = () => null;
  }
  contains(other: unknown): boolean {
    for (let node = other as Node | null; node; node = node.parentNode) if (node === this) return true;
    return false;
  }
  measureInWindow(done: (x: number, y: number, width: number, height: number) => void): void {
    done(this.rect.x, this.rect.y, this.rect.width, this.rect.height);
  }
}

const scroller = (rect: AnchorRect, around: Node | null = null): Node => new Node(rect, around, true);
const part = (anchor: Node, layer: object = {}): AnchorRect[] => {
  const seen: AnchorRect[] = [];
  partInView(anchor, layer, WINDOW).measureInWindow?.((x, y, width, height) => seen.push({ x, y, width, height }));
  return seen;
};

describe('partInView (native)', () => {
  it('is the whole box of an anchor that nothing scrolls, wherever it is', () => {
    expect(part(new Node(box(10, 900, 40, 20), new Node(box(0, 0, 5, 5))))).toEqual([box(10, 900, 40, 20)]);
  });

  it('is cut by every scroll view around the anchor, and by the window', () => {
    const outer = scroller(box(0, 100, 300, 700));
    const inner = scroller(box(20, 200, 200, 600), outer);
    expect(part(new Node(box(10, 190, 400, 20), inner))).toEqual([box(20, 200, 200, 10)]);
    expect(part(new Node(box(20, 630, 40, 20), inner))).toEqual([box(20, 630, 40, 10)]);
  });

  it('stops at a scroll view that is around the place it is drawn in: the screen that opened the modal', () => {
    const screen = scroller(box(0, 0, 320, 50));
    const modal = new Node(box(0, 0, 320, 640), screen);
    const body = scroller(box(0, 100, 320, 300), modal);
    expect(part(new Node(box(10, 200, 40, 20), body), new Node(box(0, 0, 0, 0), modal))).toEqual([box(10, 200, 40, 20)]);
  });

  it('answers no box when the anchor or what scrolls it is hidden, as a device does for a hidden view', () => {
    const none = box(0, 0, 0, 0);
    expect(part(new Node(box(10, 200, 40, 20), scroller(none)))).toEqual([none]);
    expect(part(new Node(none, scroller(box(0, 100, 320, 300))))).toEqual([none]);
  });

  it('is the whole box on a React Native whose views do not know what is around them', () => {
    const done = vi.fn();
    const old = { measureInWindow: (tell: (...rect: number[]) => void) => tell(10, 900, 40, 20) };
    partInView({ current: old }, {}, WINDOW).measureInWindow?.(done);
    expect(done).toHaveBeenCalledWith(10, 900, 40, 20);
  });

  it('does not answer for an anchor that is not mounted', () => {
    const done = vi.fn();
    partInView({ current: null }, {}, WINDOW).measureInWindow?.(done);
    expect(done).not.toHaveBeenCalled();
  });
});

describe('isInView (native)', () => {
  it.each([
    ['any of it left', box(0, 80, 40, 20), box(0, 99, 40, 1), true],
    ['only its edge left', box(0, 80, 40, 20), box(0, 100, 40, 0), false],
    ['none left down', box(0, 80, 40, 20), box(0, 110, 40, -10), false],
    ['none left across', box(0, 80, 40, 20), box(60, 80, -20, 20), false],
    ['a point inside', box(5, 80, 0, 0), box(5, 80, 0, 0), true],
    ['a point outside', box(5, 80, 0, 0), box(5, 100, 0, -20), false],
  ])('%s', (_name, anchor, left, seen) => {
    expect(isInView(anchor, left)).toBe(seen);
  });
});
