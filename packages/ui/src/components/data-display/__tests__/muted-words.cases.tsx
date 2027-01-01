import { cleanup, screen } from '@testing-library/react';
import type * as React from 'react';
import { describe, expect, it } from 'vitest';

import { expectRead, groundsOf, THEMES } from '../../layout/__tests__/pointed-parts-contrast.cases';
import type { BoxBaseProps } from '../../layout/Box/Box.base';
import { paintedOver } from '../../../tokens/hold-contrast';
import type { UiTheme } from '../../../tokens/theme';

export type Around = Pick<BoxBaseProps, 'bg' | 'bgStep' | 'tint'>;

/** What a part that paints no ground of its own stands on. */
export const AROUND: readonly Around[] = [{}, { tint: { color: 'primary', alpha: 0.12 } }, { bg: 'primary' }, { bg: 'danger', bgStep: 'solid' }];

/** The word every part below writes in the muted ink, or a link in the role's. */
export const MUTED = 'A quiet sentence';

/** The muted words of the parts that write straight on what lies around them: each reads at the theme's `text` there, the page included (FUT-8236). */
export function mutedWordCases(renderer: 'web' | 'native', draw: (theme: UiTheme, part: React.ReactElement, around: Around) => void, parts: Readonly<Record<string, React.ReactElement>>): void {
  describe.each(THEMES)(`a muted word, ${renderer}, %s`, (_name, theme) => {
    it.each(Object.keys(parts))('%s: on the page, on a tint and in a filled Box', (part) => {
      for (const around of AROUND) {
        draw(theme, parts[part] as React.ReactElement, around);
        const page = [theme.palette.background.default, theme.palette.background.paper];
        const grounds = around.bg ? groundsOf(theme, screen.getByTestId('around'), true) : page;
        const own = getComputedStyle(screen.getByText(MUTED)).backgroundColor || 'rgba(0, 0, 0, 0)';
        const tint = around.tint ? [getComputedStyle(screen.getByTestId('around')).backgroundColor] : ['rgba(0, 0, 0, 0)'];
        expect(tint[0], 'the ground of the Box around').not.toBe('');
        expectRead(theme, 'text', getComputedStyle(screen.getByText(MUTED)).color, paintedOver(tint, grounds), [own]);
        cleanup();
      }
    });
  });
}
