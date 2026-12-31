import { cleanup, fireEvent, render } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { wordsIn } from './Box.fill-words.cases';
import { READS_FOR_SURE } from '../../../../tokens/__tests__/any-seed';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { resolveContrast } from '../../../../tokens/contrast.core';
import { createUiTheme, type UiTheme } from '../../../../tokens/theme';
import type { BoxBackground } from '../Box.base';

/** Every ground a box can take: a new one that is not listed here does not compile. */
const EVERY_GROUND: Record<BoxBackground, true> = {
  default: true, paper: true, raised: true, sunken: true, transparent: true, inverse: true, 'inverse-opaque': true,
  selected: true, hover: true, divider: true, white: true, 'always-light': true,
  'soft-success': true, 'soft-warning': true, 'soft-danger': true, 'soft-info': true,
  primary: true, secondary: true, neutral: true, danger: true, warning: true, success: true, info: true,
};
const GROUNDS = Object.keys(EVERY_GROUND) as BoxBackground[];

/** The default brand, one that takes black words and one that takes white. */
const THEMES = (['light', 'dark'] as const).flatMap((mode) => (['default', '#ffd600', '#1d4ed8'] as const).map((brand) => [mode, brand] as const));

interface Renderer {
  name: string;
  /** A box on the paper with `hover: { bg }`, or one with that `bg` for good, holding plain words. Its test id is `box`. */
  boxed: (theme: UiTheme, bg: BoxBackground, kind: 'hover' | 'still') => React.JSX.Element;
}

/** Plain words on the ground a `hover` paints: the ink a still box of that ground gives them, and readable. */
export function hoverWordsCases({ name, boxed }: Renderer): void {
  describe(`the plain words of a hovered Box, ${name}`, () => {
    it.each(THEMES)('read as on a still box of the ground: %s, %s', (mode, brand) => {
      const theme = createUiTheme({ mode, ...(brand !== 'default' && { palette: { primary: brand } }) });
      const { text: asked } = resolveContrast(theme.contrast);
      for (const bg of GROUNDS) {
        const still = wordsIn(render(boxed(theme, bg, 'still')).getByTestId('box'));
        cleanup();
        const box = render(boxed(theme, bg, 'hover')).getByTestId('box');
        // jsdom has no `PointerEvent`: without one, `pointerType` never reaches the handler.
        fireEvent(box, Object.assign(new MouseEvent('pointerover', { bubbles: true, relatedTarget: document.body }), { pointerType: 'mouse' }));
        const hovered = wordsIn(box);
        cleanup();
        expect(hovered, bg).toHaveLength(2);
        expect(hovered, bg).toEqual(still);
        expect(hovered.filter(({ ink, ground }) => exactSeen(ink, ground) * READS_FOR_SURE < asked), bg).toEqual([]);
      }
    });
  });
}
