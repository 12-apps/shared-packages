import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, it } from 'vitest';

import { expectRead, groundsOf } from './pointed-parts-contrast.cases';
import { expectSeenAround, expectSeenOnCard, expectTypedFails, PLACES, TYPED_THEMES } from './typed-marks.cases';
import { createTheme, ThemeProvider } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import type { UiTheme } from '../../../tokens/theme';
import { doneIconSx } from '../../feedback/SequenceResolver/SequenceResolver.styles';
import { breathingHalo } from '../../../box-extras';
import { Box } from '../Box/Box';
import type { BoxBaseProps } from '../Box/Box.base';
import { clearStyles, FreshStyles } from '../Box/__tests__/FreshStyles';
import { Card } from '../Card/Card';
import { RowButton } from '../RowButton/RowButton';
import { emittedCss } from '../SettingCard/__tests__/emitted-css';

afterEach(() => {
  cleanup();
  clearStyles();
});

const around = (): Element => screen.getByTestId('around');
const part = (): HTMLElement => screen.getByTestId('part');

/** Draws `element` in each place and reads it there. */
const inEachPlace = (theme: UiTheme, element: React.ReactElement, read: (filled: boolean) => void): void => {
  for (const { fill, filled } of PLACES) {
    render(
      <FreshStyles>
        <ThemeProvider theme={createTheme(muiThemeOptionsFrom(theme))}>
          <Box {...(fill as BoxBaseProps | undefined)} dataTestId="around">{element}</Box>
        </ThemeProvider>
      </FreshStyles>,
    );
    read(filled);
    cleanup();
  }
};

/** What the part's rule for `state` gives `property`, the last colour of a shorthand. */
const inState = (state: string, property: string): string => {
  const rule = emittedCss(part()).split('}').find((block) => block.includes(`${state}{`)) ?? '';
  return new RegExp(`[{;]${property}:([^;]+)`, 'u').exec(rule)?.[1]?.replace(/^.*solid /u, '') ?? `no ${property} under ${state}`;
};

describe.each(TYPED_THEMES)('a role the host stated whole, %s', (_name, theme) => {
  it('is no mark as typed', () => expectTypedFails(theme));

  it('shows the edge of a Card with an accent, and of one under the pointer', () => {
    inEachPlace(theme, <Card accent="success" dataTestId="part">Delivery</Card>, () => expectSeenOnCard(theme, getComputedStyle(part()).borderLeftColor));
    inEachPlace(theme, <Card variant="outlined" interactive dataTestId="part">Delivery</Card>, () => expectSeenOnCard(theme, inState(':hover', 'border-color')));
  });

  it('shows the halo and the pulse of a Card around it, and its spinner on it', () => {
    inEachPlace(theme, <Card halo={breathingHalo('warning')} dataTestId="part">Delivery</Card>, (filled) =>
      expectSeenAround(theme, getComputedStyle(part()).borderTopColor, around(), filled));
    inEachPlace(theme, <Card pulse dataTestId="part">Delivery</Card>, (filled) =>
      expectSeenAround(theme, inState('::after', 'background-color'), around(), filled));
    inEachPlace(theme, <Card loading dataTestId="part">Delivery</Card>, () =>
      expectSeenOnCard(theme, getComputedStyle(screen.getByRole('progressbar')).color));
  });

  it('shows the keyboard ring of a RowButton, and its words under the pointer', () => {
    inEachPlace(theme, <RowButton onClick={() => undefined} dataTestId="part">Delivery</RowButton>, (filled) =>
      expectSeenAround(theme, inState(':focus-visible', 'outline'), around(), filled));
    inEachPlace(theme, <RowButton hover="ink" onClick={() => undefined} dataTestId="part">Delivery</RowButton>, (filled) =>
      expectRead(theme, 'text', inState(':hover:not(:disabled)', 'color'), groundsOf(theme, around(), filled)));
  });

  it('shows the words of a RowButton under the pointer on a tint', () => {
    render(
      <FreshStyles>
        <ThemeProvider theme={createTheme(muiThemeOptionsFrom(theme))}>
          <Box tint={{ color: 'primary', alpha: 0.12 }} dataTestId="around"><RowButton hover="ink" onClick={() => undefined} dataTestId="part">Delivery</RowButton></Box>
        </ThemeProvider>
      </FreshStyles>,
    );
    const page = [theme.palette.background.default, theme.palette.background.paper];
    expectRead(theme, 'text', inState(':hover:not(:disabled)', 'color'), page, [getComputedStyle(around()).backgroundColor]);
  });

  it('shows the icon of a sequence that is done', () => {
    const { color } = doneIconSx as { color: (from: UiTheme) => string };
    expectRead(theme, 'nonText', color(theme), [theme.palette.background.default, theme.palette.background.paper]);
  });
});
