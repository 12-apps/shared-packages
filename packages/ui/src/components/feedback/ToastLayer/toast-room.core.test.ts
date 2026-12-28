import { describe, expect, it } from 'vitest';

import { cardRoom, type CardBoxes } from './toast-room.core';

const units = { spacing: (n: number) => n * 8, design: (px: number) => px };
const room = (over: Partial<CardBoxes> = {}) =>
  cardRoom(
    { row: { width: 400, height: 40 }, sentence: { width: 300, height: 28 }, text: { width: 280, height: 20 }, buttons: { width: 84, height: 40 }, ...over },
    units,
  );

describe('cardRoom', () => {
  it('leaves the row to wrap by itself until it is measured', () => {
    const unread = { stacked: null, scrolls: false, floor: 0 };
    expect(room({ row: { width: null, height: null } })).toEqual(unread);
    expect(room({ text: { width: null, height: null } })).toEqual(unread);
  });

  // The sentence's 192, a gap of 12 and buttons of 84.
  it.each([
    [288, false],
    [287.96, false],
    [287.9, true],
  ])('puts the buttons under the sentence where a wrapping row would: %d px wide', (width, stacked) => {
    expect(room({ row: { width, height: 40 } }).stacked).toBe(stacked);
  });

  it('never stacks a card with no buttons', () => {
    expect(room({ row: { width: 192, height: 40 }, buttons: null }).stacked).toBe(false);
  });

  // Text and its paddings, 100 + 8, in a sentence as tall as the card lets it be.
  it.each([
    [108, false],
    [107, false],
    [106.9, true],
  ])('scrolls once the text is over 1 px taller than its room: %d px', (height, scrolls) => {
    expect(room({ text: { width: 280, height: 100 }, sentence: { width: 300, height } }).scrolls).toBe(scrolls);
  });

  it('does not scroll before its room is measured', () => {
    expect(room({ sentence: { width: null, height: null } }).scrolls).toBe(false);
  });

  it.each([
    ['one line beside its buttons', {}, 16 + 40],
    ['one line and no button', { buttons: null }, 16 + 28],
    ['a long text beside short buttons', { text: { width: 280, height: 300 }, buttons: { width: 84, height: 20 } }, 16 + 48],
    ['a long text over its buttons', { row: { width: 200, height: 400 }, text: { width: 190, height: 300 }, buttons: { width: 84, height: 88 } }, 16 + 48 + 4 + 88],
  ] as const)('keeps every button and a little of the sentence: %s', (_, over, floor) => {
    expect(room(over).floor).toBe(floor);
  });
});
