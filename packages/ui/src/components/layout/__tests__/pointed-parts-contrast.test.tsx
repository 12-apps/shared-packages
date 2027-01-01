import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, it } from 'vitest';

import { expectRead, FILLS, groundsOf, THEMES } from './pointed-parts-contrast.cases';
import { createTheme, ThemeProvider } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import type { UiTheme } from '../../../tokens/theme';
import { clearStyles, FreshStyles } from '../Box/__tests__/FreshStyles';
import { Box } from '../Box/Box';
import type { BoxBaseProps } from '../Box/Box.base';
import { CollapsibleTrigger } from '../Collapsible/Collapsible.trigger';
import { emittedCss } from '../SettingCard/__tests__/emitted-css';
import { TargetCard } from '../TargetCard/TargetCard';

afterEach(() => {
  cleanup();
  clearStyles();
});

const draw = (theme: UiTheme, part: React.ReactElement, fill?: BoxBaseProps) =>
  render(
    <FreshStyles>
      <ThemeProvider theme={createTheme(muiThemeOptionsFrom(theme))}>
        <Box {...fill} dataTestId="around">{part}</Box>
      </ThemeProvider>
    </FreshStyles>,
  );

/** What the part's rule for `state` gives `property`, the last colour of a shorthand. */
const inState = (state: string, property: string): string => {
  const rule = emittedCss(screen.getByTestId('part')).split('}').find((block) => block.includes(`${state}{`)) ?? '';
  return new RegExp(`[{;]${property}:([^;]+)`, 'u').exec(rule)?.[1]?.replace(/^.*solid /u, '') ?? `no ${property} under ${state}`;
};

describe.each(THEMES)('the parts of a screen that are pressed, %s', (_name, theme) => {
  it.each([false, true])('a Collapsible trigger reads in each state, expanded %s', (expanded) => {
    for (const fill of FILLS) {
      draw(theme, <CollapsibleTrigger expanded={expanded} onClick={() => undefined} dataTestId="part">Delivery</CollapsibleTrigger>, fill);
      const grounds = groundsOf(theme, screen.getByTestId('around'), fill !== undefined);
      const { color, backgroundColor } = getComputedStyle(screen.getByTestId('part'));
      expectRead(theme, 'text', color, grounds, [backgroundColor]);
      for (const state of [':hover', ':active']) expectRead(theme, 'text', inState(state, 'color'), grounds, [inState(state, 'background-color')]);
      expectRead(theme, 'nonText', inState(':focus', 'outline'), grounds);
      cleanup();
    }
  });

  it('a TargetCard shows its border under the pointer and its ring under the keyboard', () => {
    for (const fill of FILLS) {
      for (const look of [{}, { bg: 'selected' }, { tint: { color: 'primary', alpha: 0.12 } }] as const) {
        draw(theme, <TargetCard heading="Pix" onClick={() => undefined} {...look} dataTestId="part" />, fill);
        const grounds = groundsOf(theme, screen.getByTestId('around'), fill !== undefined);
        const border = inState(':hover', 'border-color');
        expectRead(theme, 'nonText', border, grounds);
        expectRead(theme, 'nonText', border, grounds, [getComputedStyle(screen.getByTestId('part')).backgroundColor]);
        expectRead(theme, 'nonText', inState(':has(:focus-visible)', 'outline'), grounds);
        cleanup();
      }
    }
  });
});
