import { describe, expect, it } from 'vitest';

import { placeFieldList } from './field-list.place.native';

const LAYER = { x: 0, y: 0, width: 390, height: 800 };
const field = (y: number) => ({ x: 16, y, width: 358, height: 56 });
const content = (height: number) => ({ x: 16, y: 0, width: 358, height });
const free = { maxHeight: 300, visibleEnd: null, layoutWidth: 390 };

describe('placeFieldList', () => {
  it('sits on the field, as wide as it, no taller than its cap', () => {
    expect(placeFieldList({ field: field(100), layer: LAYER, content: content(900) }, free)).toEqual({
      left: 16, width: 358, top: 156, maxHeight: 300,
    });
  });

  it('goes over a field near the bottom, held by its lower edge, only for a list that does not fit under it', () => {
    const near = { field: field(700), layer: LAYER };
    expect(placeFieldList({ ...near, content: content(300) }, free)).toEqual({
      left: 16, width: 358, bottom: 100, maxHeight: 300,
    });
    expect(placeFieldList({ ...near, content: content(36) }, free)).toMatchObject({ top: 756, maxHeight: 36 });
  });

  it('ends above the keyboard, and scrolls where neither side has room for it whole', () => {
    const place = placeFieldList({ field: field(200), layer: LAYER, content: content(900) }, { ...free, visibleEnd: 500 });
    expect(place).toMatchObject({ top: 256, maxHeight: 236 });
    expect(
      placeFieldList({ field: field(200), layer: LAYER, content: content(900) }, { ...free, visibleEnd: 400 }),
    ).toMatchObject({ bottom: 600, maxHeight: 192 });
  });

  it('leaves the window with a field scrolled out of it, and has no height where neither side has room', () => {
    expect(placeFieldList({ field: field(900), layer: LAYER, content: content(300) }, free)).toMatchObject({ bottom: -100 });
    const tall = { x: 0, y: 4, width: 390, height: 796 };
    expect(placeFieldList({ field: tall, layer: LAYER, content: content(300) }, free).maxHeight).toBe(0);
  });

  it('keeps to the window over a document longer than it, scrolled or not', () => {
    const long = { ...LAYER, height: 2400 };
    expect(
      placeFieldList({ field: field(700), layer: long, content: content(300) }, { ...free, visibleEnd: 800 }),
    ).toMatchObject({ bottom: 1700, maxHeight: 300 });
    expect(
      placeFieldList({ field: field(200), layer: { ...long, y: -1000 }, content: content(900) }, { ...free, visibleEnd: 400 }),
    ).toMatchObject({ bottom: 1200, maxHeight: 192 });
  });

  it('answers in the layer own px: a layer that starts lower, and one zoomed by CSS', () => {
    const lower = { x: 10, y: 50, width: 380, height: 700 };
    expect(
      placeFieldList({ field: field(100), layer: lower, content: content(80) }, { ...free, layoutWidth: 380 }),
    ).toMatchObject({ left: 6, top: 106 });
    const zoomed = { x: 0, y: 0, width: 780, height: 1600 };
    expect(
      placeFieldList(
        { field: { x: 32, y: 200, width: 716, height: 112 }, layer: zoomed, content: content(1800) },
        { ...free, layoutWidth: 390 },
      ),
    ).toEqual({ left: 16, width: 358, top: 156, maxHeight: 300 });
  });

  it('takes a layer not laid out yet, or a rounded width, as no zoom', () => {
    const boxes = { field: field(100), layer: { ...LAYER, width: 390.4 }, content: content(80) };
    expect(placeFieldList(boxes, { ...free, layoutWidth: null }).left).toBe(16);
    expect(placeFieldList(boxes, free).left).toBe(16);
  });
});
