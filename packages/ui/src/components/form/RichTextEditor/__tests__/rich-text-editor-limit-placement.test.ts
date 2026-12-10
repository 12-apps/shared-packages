/**
 * WHERE THE LIMIT WORDS GO (FUT-6540, round 2).
 *
 * The words are drawn out of flow, so they never add a toolbar row. Where they
 * go is measured: left of the counter when its row has room there, right of it
 * when the counter starts a row of its own, and nowhere otherwise (round 4:
 * nothing is drawn over the text; the red counter and the live region say it).
 * jsdom lays nothing out, so the boxes here are stubbed.
 */
import { describe, expect, it } from 'vitest';

import { placementFor, rowRoomOf } from '../RichTextEditor.counter';

type Box = { left: number; right: number; top: number; bottom: number };

const place = (element: HTMLElement, box: Box) => {
  element.getBoundingClientRect = () =>
    ({ ...box, x: box.left, y: box.top, width: box.right - box.left, height: box.bottom - box.top }) as DOMRect;
  return element;
};

const toolbarOf = (frame: Box, items: Array<{ box: Box; grows?: boolean }>, counterBox: Box) => {
  const toolbar = place(document.createElement('div'), frame);
  toolbar.style.paddingLeft = '8px';
  toolbar.style.paddingRight = '8px';
  for (const item of items) {
    const element = place(document.createElement('div'), item.box);
    element.style.flexGrow = item.grows ? '1' : '0';
    toolbar.append(element);
  }
  const counter = place(document.createElement('div'), counterBox);
  counter.style.flexGrow = '0';
  counter.style.marginRight = '8px';
  toolbar.append(counter);
  return { toolbar, counter };
};

const ROW = { top: 0, bottom: 48 };
const SECOND_ROW = { top: 48, bottom: 88 };

describe('Given the counter on the buttons row, pushed right by the spacer', () => {
  it('then the spacer counts as free room up to the last button', () => {
    const { toolbar, counter } = toolbarOf(
      { left: 0, right: 600, ...ROW },
      [{ box: { left: 8, right: 200, ...ROW } }, { box: { left: 200, right: 540, ...ROW }, grows: true }],
      { left: 540, right: 584, ...ROW },
    );

    expect(rowRoomOf(counter, toolbar)).toEqual({ before: 340, after: 0 });
  });
});

describe('Given the counter wrapped onto a row of its own', () => {
  it('then the buttons on the row above take no room from it', () => {
    const { toolbar, counter } = toolbarOf(
      { left: 0, right: 320, top: 0, bottom: 88 },
      [{ box: { left: 8, right: 312, ...ROW } }, { box: { left: 312, right: 312, ...ROW }, grows: true }],
      { left: 8, right: 52, ...SECOND_ROW },
    );

    expect(rowRoomOf(counter, toolbar)).toEqual({ before: 0, after: 252 });
  });
});

describe('Given the room either side of the counter', () => {
  it('then the words go left of it when they and their gap fit there', () => {
    expect(placementFor(150, 8, { before: 158, after: 0 })).toBe('before');
  });

  it('then right of it when only that side fits', () => {
    expect(placementFor(150, 8, { before: 0, after: 252 })).toBe('after');
  });

  it('then hidden when neither side fits, or nothing was measured', () => {
    expect(placementFor(150, 8, { before: 157, after: 157 })).toBe('hidden');
    expect(placementFor(0, 8, { before: 400, after: 400 })).toBe('hidden');
  });
});
