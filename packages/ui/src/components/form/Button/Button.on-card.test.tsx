/**
 * A FILLED BUTTON WITH A TRANSLUCENT BRAND, ON A GRADIENT CARD OF THAT BRAND (FUT-8028).
 *
 * The two see-through layers made a ground nobody chose the ink for: the label
 * read 8.89:1 before the theme computed its roles, and 3.18:1 after.
 */
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Button } from './Button';
import { createTheme, ThemeProvider } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { isTranslucent } from '../../../tokens/hold-contrast';
import { createUiTheme } from '../../../tokens/theme';
import { Card } from '../../layout/Card/Card';

const SEEDS = ['rgba(21, 101, 192, 0.6)', 'rgba(233, 30, 99, 0.6)', 'rgba(14, 159, 110, 0.4)'];
const CASES = SEEDS.flatMap((seed) =>
  (['light', 'dark'] as const).flatMap((mode) => [4.5, 7].flatMap((text) => (['solid', 'gradient'] as const).map((variant) => ({ seed, mode, text, variant })))),
);

/** The declarations of the button's own rule: at rest, or in its `:hover`. */
const declared = (button: HTMLElement, state: '' | ':hover'): CSSStyleDeclaration[] =>
  [...document.styleSheets]
    .flatMap((sheet) => [...sheet.cssRules])
    .filter((rule): rule is CSSStyleRule => 'selectorText' in rule)
    .filter((rule) => [...button.classList].some((name) => rule.selectorText === `.${name}${state}`))
    .map((rule) => rule.style);
const lastOf = (rules: CSSStyleDeclaration[], property: string): string =>
  rules.map((rule) => rule.getPropertyValue(property)).filter(Boolean).at(-1) ?? '';
const coloursIn = (value: string): string[] => value.match(/#[0-9a-f]{3,8}|rgba?\([^)]*\)/gi) ?? [];

describe('a filled Button of a translucent brand on a gradient Card', () => {
  it.each(CASES)('$variant holds $text at rest and hovered, $seed $mode', ({ seed, mode, text, variant }) => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode, contrast: { text }, palette: { primary: seed } })));
    render(
      <ThemeProvider theme={theme}>
        <Card variant="gradient">
          <Button variant={variant} data-testid="on-card">Abrir</Button>
        </Card>
      </ThemeProvider>,
    );
    const button = screen.getByTestId('on-card');
    const rest = declared(button, '');
    const ink = lastOf(rest, 'color');
    const property = variant === 'solid' ? 'background-color' : 'background';
    const fills = [rest, ...(variant === 'solid' ? [declared(button, ':hover')] : [])].flatMap((rules) => coloursIn(lastOf(rules, property)));

    expect(fills).toHaveLength(2);
    for (const fill of fills) {
      expect(isTranslucent(fill), fill).toBe(false);
      expect(exactSeen(ink, fill), fill).toBeGreaterThanOrEqual(text);
    }
  });

  it('keeps the fill as typed off the card', () => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ palette: { primary: SEEDS[0] as string } })));
    render(
      <ThemeProvider theme={theme}>
        <Button data-testid="off-card">Abrir</Button>
      </ThemeProvider>,
    );
    expect(isTranslucent(lastOf(declared(screen.getByTestId('off-card'), ''), 'background-color'))).toBe(true);
  });
});
