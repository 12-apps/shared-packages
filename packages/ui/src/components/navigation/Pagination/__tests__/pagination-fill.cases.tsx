import { cleanup, render } from '@testing-library/react';
import type * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { exactSeen } from '../../../../tokens/__tests__/measure';
import { createUiTheme } from '../../../../tokens/theme';
import type { Shell } from '../../../../test-utils/__tests__/contrast-grid';
import { lineOn, readingsUnder } from '../../../../test-utils/__tests__/painted-words';
import type { PaginationBaseProps } from '../Pagination.base';

/** The current page's fill, and the dot, take the `color` the caller picks. */
export const fillFollowsColour = (shell: Shell, Pagination: React.ComponentType<PaginationBaseProps>): void => {
  const theme = createUiTheme({ mode: 'light' });
  const page = { ground: theme.palette.background.default, ink: theme.palette.text.primary };
  const fills = { primary: theme.palette.primary.main, secondary: theme.palette.secondary.main, neutral: theme.palette.grey[700] };
  const draw = (props: Partial<PaginationBaseProps>, place = 'page'): HTMLElement => {
    const row = <Pagination pageSizeLabel="Per page" page={2} count={3} onChange={() => undefined} dataTestId="p" {...props} />;
    const { getByTestId } = render(shell.wrap(theme, shell.places[place]?.(row)));
    return getByTestId('p-page-2');
  };
  const sameColour = (a: string | undefined, b: string): void => expect(exactSeen(a ?? page.ground, b)).toBeCloseTo(1, 2);

  afterEach(cleanup);
  describe('the current page', () => {
    it.each(['primary', 'secondary', 'neutral'] as const)('is filled with %s', (color) => {
      for (const variant of ['default', 'rounded'] as const) {
        const [number] = readingsUnder(draw({ variant, color }), page);
        sameColour(number?.grounds[0], fills[color]);
        cleanup();
      }
    });

    it.each(['primary', 'secondary', 'neutral'] as const)('is a dot of %s', (color) => {
      sameColour(lineOn(draw({ variant: 'dots', color }), page.ground, ['background-color']).ink, fills[color]);
    });

    it('shows where it ends on a Box of its own colour, filled or as a dot', () => {
      const filled = lineOn(draw({}, 'filled Box'), page.ground, ['border', 'border-color', 'border-top-color']);
      expect(filled.ratio).toBeGreaterThanOrEqual(3);
      cleanup();
      const dot = lineOn(draw({ variant: 'dots' }, 'filled Box'), page.ground, ['background', 'background-color']);
      expect(dot.ratio).toBeGreaterThanOrEqual(3);
    });
  });
};
