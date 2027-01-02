import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { createTheme, ThemeProvider } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { paintedOver, worstRatio } from '../../../../tokens/hold-contrast';
import { createUiTheme, type UiTheme } from '../../../../tokens/theme';
import { clearStyles, FreshStyles } from '../../../layout/Box/__tests__/FreshStyles';
import { Box } from '../../../layout/Box/Box';
import type { BoxBaseProps } from '../../../layout/Box/Box.base';
import { Avatar } from '../../Avatar/Avatar';
import { Chip } from '../Chip';

afterEach(() => {
  cleanup();
  clearStyles();
});

const COLORS = ['primary', 'secondary', 'success', 'warning', 'danger', 'info', 'neutral'] as const;
const VARIANTS = ['filled', 'soft', 'outlined'] as const;
const LEVELS = [{ text: 4.5, nonText: 3 }, { text: 7, nonText: 4.5 }];
const THEMES = (['light', 'dark'] as const).flatMap((mode) =>
  LEVELS.flatMap((contrast) => ['#6366f1', '#ffd54f', '#1b2a4a'].map((primary) => [`${mode}, ${primary}, at ${contrast.text}`, createUiTheme({ mode, contrast, palette: { primary } })] as const)),
);

const draw = (theme: UiTheme, ui: React.ReactNode, fill?: BoxBaseProps) =>
  render(
    <FreshStyles>
      <ThemeProvider theme={createTheme(muiThemeOptionsFrom(theme))}>
        <Box {...fill} dataTestId="around">{ui}</Box>
      </ThemeProvider>
    </FreshStyles>,
  );
const disc = (id: string): string[] => {
  const { color, backgroundColor } = getComputedStyle(screen.getByTestId(id));
  return [color, backgroundColor];
};

describe.each(THEMES)('a chip, %s', (_name, theme) => {
  const { nonText } = theme.contrast as { nonText: number };

  it.each(COLORS)('keeps the disc and the letters of a %s Avatar, in every role and variant', (stated) => {
    draw(
      theme,
      <>
        <Avatar color={stated} dataTestId="alone">A</Avatar>
        {COLORS.flatMap((color) =>
          VARIANTS.map((variant) => <Chip key={color + variant} label="Ana" color={color} variant={variant} avatar={<Avatar color={stated} dataTestId={`${color}-${variant}`}>A</Avatar>} />),
        )}
      </>,
    );
    const alone = disc('alone');
    // What its letters read on that disc is `avatar-contrast.test.tsx`'s.
    for (const color of COLORS) for (const variant of VARIANTS) expect(disc(`${color}-${variant}`), `${color} ${variant}`).toEqual(alone);
  });

  it.each(COLORS)('shows where a soft %s chip ends inside a filled Box', (color) => {
    for (const fill of [{ bg: 'primary' }, { bg: 'secondary' }, { bg: 'danger', bgStep: 'solid' }] as const) {
      draw(theme, <Chip label="Pix" variant="soft" color={color} dataTestId="chip" />, fill);
      const around = [getComputedStyle(screen.getByTestId('around')).backgroundColor];
      const { backgroundColor, boxShadow } = getComputedStyle(screen.getByTestId('chip'));
      const edge = /(?:#|rgba?\()[^)\s]*(?:[^)]*\))?/u.exec(boxShadow)?.[0];
      const shown = [...paintedOver([backgroundColor], around), ...(edge ? paintedOver([edge], paintedOver([backgroundColor], around)) : [])];
      const best = Math.max(...['#ffffff', '#000000'].map((absolute) => worstRatio(absolute, around, nonText)));
      expect(Math.max(...shown.map((seen) => worstRatio(seen, around, nonText))), `${fill.bg}: ${backgroundColor}, ${boxShadow} on ${around.join()}`).toBeGreaterThanOrEqual(Math.min(nonText, best));
      cleanup();
    }
  });
});
