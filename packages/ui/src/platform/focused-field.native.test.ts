import { TextInput } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { claimFocus, fieldOf, noteField, revealBy, type FieldScroller } from './focused-field.native';

const box = { top: 64, height: 120 };

describe('revealBy', () => {
  it.each([
    ['in view already', { top: 100, height: 40 }, 0],
    ['flush with both edges', { top: 64, height: 120 }, 0],
    ['under the foot, with air below it', { top: 200, height: 40 }, 64],
    ['over the top, with air above it', { top: 20, height: 40 }, -52],
    ['taller than the box, by its top', { top: 100, height: 300 }, 36],
    ['taller than the box and at its top already', { top: 64, height: 300 }, 0],
    ['nearly as tall as the box, never past its top', { top: 70, height: 118 }, 6],
  ])('moves a field %s', (_name, field, by) => {
    expect(revealBy(field, box)).toBe(by);
  });

  it.each([
    ['over the top, with that room above it', { top: 20, height: 40 }, -60],
    ['in view already, closer to the top than the room', { top: 66, height: 40 }, 0],
    ['taller than the box, with that room over its top', { top: 100, height: 300 }, 20],
    ['taller than the box, never further down than it is', { top: 70, height: 300 }, 0],
  ])('keeps the room a caller asks for: a field %s', (_name, field, by) => {
    expect(revealBy(field, box, 16)).toBe(by);
  });

  it.each([
    ['under the foot, with that room below it', { top: 200, height: 40 }, 80],
    ['in view, closer to the foot than the room', { top: 130, height: 40 }, 10],
    ['in view, with that room below it', { top: 120, height: 40 }, 0],
    ['over the top, by the air there', { top: 20, height: 40 }, -52],
    ['taller than the box, by its top', { top: 100, height: 300 }, 36],
  ])('keeps the room a caller asks for below: a field %s', (_name, field, by) => {
    expect(revealBy(field, box, undefined, 24)).toBe(by);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

const focused = (field: Element): void => {
  const state = TextInput.State as unknown as { currentlyFocusedField: () => unknown };
  vi.spyOn(state, 'currentlyFocusedField').mockReturnValue(field);
};

describe('fieldOf', () => {
  it('is the focused field until the layer around it ends the event there', () => {
    const field = document.createElement('input');
    focused(field);
    const event = { nativeEvent: {} };
    expect(fieldOf(event)).toBe(field);
    claimFocus(event);
    expect(fieldOf(event)).toBeNull();
    expect(fieldOf({ nativeEvent: {} })).toBe(field);
  });
});

describe('noteField', () => {
  const scroller = (): FieldScroller => ({ node: null, field: null });

  it('tells a scroller those between it and the field, from the innermost out, for the last event alone', () => {
    focused(document.createElement('input'));
    const [inner, middle, outer] = [scroller(), scroller(), scroller()];
    const event = { nativeEvent: {} };
    for (const at of [inner, middle, outer]) noteField(at, event);
    expect(inner.inside).toHaveLength(0);
    expect(outer.inside?.map((at) => [inner, middle].indexOf(at))).toEqual([0, 1]);
    noteField(outer, { nativeEvent: {} });
    expect(outer.inside).toHaveLength(0);
  });

  it('keeps the field, and those between, as a button inside takes the focus and the field is still named', () => {
    const field = document.createElement('input');
    focused(field);
    const [inner, outer] = [scroller(), scroller()];
    const event = { nativeEvent: {}, target: field };
    for (const at of [inner, outer]) noteField(at, event);
    noteField(outer, { nativeEvent: {}, target: document.createElement('button') });
    expect(outer.field).toBe(field);
    expect(outer.inside?.map((at) => at === inner)).toEqual([true]);
  });

  it('tells a scroller of none in a layer over it', () => {
    focused(document.createElement('input'));
    const [over, page] = [scroller(), scroller()];
    const event = { nativeEvent: {} };
    noteField(over, event);
    claimFocus(event);
    noteField(page, event);
    expect(page.inside).toHaveLength(0);
  });
});
