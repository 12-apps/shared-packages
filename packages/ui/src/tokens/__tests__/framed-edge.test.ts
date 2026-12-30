import { describe, expect, it } from 'vitest';

import { heldTheme } from './held-theme';
import { exactSeen } from './measure';
import { decomposeColor } from '../color';
import { framedEdge } from '../framed-edge';
import { inkOn } from '../hold-contrast';
import { ABSOLUTE_INK } from '../absolute-ink.core';

const theme = heldTheme({ contrast: { text: 4.5, nonText: 3 } });
const min = theme.contrast.nonText;
/** A stop as typed, and where the Card moved it to. */
const [TYPED, MOVED] = ['rgb(60, 60, 160)', 'rgb(120, 120, 250)'];
const on = (grounds: string[], typedOn: string[]) => ({ ...theme, pageTheme: theme, grounds, typedOn, heldOn: grounds });
const GLASS = { edge: 'rgba(0, 0, 0, 0.1)', fills: ['rgba(255, 255, 255, 0.6)'] };
const beside = (edge: string, fill: string, ground: string): number => exactSeen(inkOn(edge, inkOn(fill, ground)), ground);

describe('framedEdge (FUT-8028)', () => {
  it('is as typed off a gradient Card, and on stops that did not move', () => {
    expect(framedEdge(theme, GLASS, min, ABSOLUTE_INK)).toBe(GLASS.edge);
    expect(framedEdge(on([MOVED], [MOVED]), GLASS, min, ABSOLUTE_INK)).toBe(GLASS.edge);
  });

  it('is as typed where the fill still reads on the moved stop', () => {
    const solid = { edge: GLASS.edge, fills: ['rgb(255, 255, 255)'] };
    expect(exactSeen('rgb(255, 255, 255)', MOVED)).toBeGreaterThanOrEqual(min);
    expect(framedEdge(on([MOVED], [TYPED]), solid, min, ABSOLUTE_INK)).toBe(solid.edge);
  });

  it('is laid thicker, in its own colour, where neither it nor the fill reads any longer', () => {
    const [fill = ''] = GLASS.fills;
    expect(Math.max(beside(GLASS.edge, fill, MOVED), exactSeen(inkOn(fill, MOVED), MOVED))).toBeLessThan(min);
    const edge = framedEdge(on([MOVED], [TYPED]), GLASS, min, ABSOLUTE_INK);
    const { values } = decomposeColor(edge);
    expect(values.slice(0, 3)).toEqual([0, 0, 0]);
    expect(beside(edge, fill, MOVED)).toBeGreaterThanOrEqual(min);
    // The nearest: one step thinner does not read.
    expect(beside(`rgba(0, 0, 0, ${(values[3] ?? 1) - 0.04})`, fill, MOVED)).toBeLessThan(min);
  });

  it('follows the ratio the theme asks', () => {
    const loose = framedEdge(on([MOVED], [TYPED]), GLASS, 1.2, ABSOLUTE_INK);
    expect(loose).toBe(GLASS.edge);
  });
});
