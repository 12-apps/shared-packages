/** `edgeOnFill`: a part inside a filled `Box` is told from the fill at the theme's number for a MARK, never at a word's (FUT-8232). */
import { describe, expect, it } from 'vitest';

import { exactSeen } from './measure';
import { resolveContrast } from '../contrast.core';
import { createUiTheme } from '../theme';
import { edgeOnFill } from '../words-on-fill';

const FILL = '#777777';
/** Stands out from the fill as a mark, and would not as a word. */
const PALE = '#e0e0e0';
/** What the fill swallows. */
const NEAR = '#888888';

describe.each(['light', 'dark'] as const)('the edge of a part in a filled Box, %s', (mode) => {
  const theme = { ...createUiTheme({ mode }), paintedOn: { grounds: [], typedOn: [], fill: [FILL] } };
  const { text, nonText } = resolveContrast(theme.contrast);

  it('takes its two grounds as this test means them', () => {
    expect(exactSeen(PALE, FILL)).toBeGreaterThanOrEqual(nonText);
    expect(exactSeen(PALE, FILL)).toBeLessThan(text);
    expect(exactSeen(NEAR, FILL)).toBeLessThan(nonText);
  });

  it('draws no line round a ground that stands out as a mark, though not as a word', () => {
    expect(edgeOnFill(theme, NEAR, PALE, false)).toBeUndefined();
  });

  it('draws no line beside a border that already reads as a mark, though not as a word', () => {
    expect(edgeOnFill(theme, PALE, NEAR, true)).toBeUndefined();
  });

  it('draws the nearest line that reads as a mark round a ground the fill swallows', () => {
    for (const bordered of [false, true]) {
      const edge = edgeOnFill(theme, NEAR, NEAR, bordered) ?? '';
      expect(exactSeen(edge, FILL), `bordered: ${bordered}`).toBeGreaterThanOrEqual(nonText);
      expect(exactSeen(edge, FILL), `bordered: ${bordered}`).toBeLessThan(text);
    }
  });

  it('draws none on the page', () => {
    expect(edgeOnFill(createUiTheme({ mode }), NEAR, NEAR, false)).toBeUndefined();
  });
});
