/**
 * `dashed` on the native Chip: the same dashed border the web draws, in the
 * colour the solid one has (a `neutral` chip's `text.secondary`); ignored on `filled`
 * and `soft`.
 */
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Chip } from '../Chip.native';
import { chipPaint } from '../Chip.look.native';
import { chipColours } from '../Chip.paint';
import { createUiTheme } from '../../../../tokens/theme';

const theme = createUiTheme();

describe('Chip dashed (native)', () => {
  it('dashes a neutral outlined chip in text.secondary', () => {
    expect(chipPaint(theme, 'outlined', 'neutral', false, true).container).toMatchObject({
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: theme.palette.text.secondary,
    });
  });

  it.each(['primary', 'warning', 'info', 'success', 'danger'] as const)('dashes a %s outlined chip in the colour of its solid border', (color) => {
    expect(chipPaint(theme, 'outlined', color, false, true).container).toMatchObject({
      borderStyle: 'dashed',
      borderColor: chipColours(theme, { variant: 'outlined', color }, 'rest').mark,
    });
  });

  it('paints the same as before without dashed', () => {
    expect(chipPaint(theme, 'outlined', 'primary', false, false)).toEqual(chipPaint(theme, 'outlined', 'primary', false));
    expect(chipPaint(theme, 'outlined', 'primary', false).container).toMatchObject({ borderStyle: 'solid' });
  });

  it('is ignored on filled and soft chips', () => {
    expect(chipPaint(theme, 'filled', 'primary', false, true)).toEqual(chipPaint(theme, 'filled', 'primary', false));
    expect(chipPaint(theme, 'soft', 'warning', false, true)).toEqual(chipPaint(theme, 'soft', 'warning', false));
  });

  it('keeps the selected tint on a dashed outlined chip', () => {
    expect(chipPaint(theme, 'outlined', 'neutral', true, true).container).toMatchObject({
      borderStyle: 'dashed',
      backgroundColor: theme.palette.action.selected,
    });
  });

  it('paints the rendered pill dashed and keeps the prop off the view', () => {
    render(<Chip label="Papel" variant="outlined" color="neutral" dashed testID="paper" />);
    const pill = screen.getByTestId('paper');
    expect(pill).toHaveStyle({ borderTopStyle: 'dashed', borderTopWidth: '1px' });
    expect(pill).not.toHaveAttribute('dashed');
  });
});
