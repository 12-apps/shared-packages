/**
 * ONE INK ON A FILLED CHIP, AND IT HOLDS THE THEME'S RATIO (FUT-8028). MUI writes a
 * stock warning in white at 3.11 and a plain letter as the avatar in grey.
 */
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { createTheme, ThemeProvider } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { alpha, getContrastRatio, hexToRgb } from '../../../../tokens/color';
import { solidRole } from '../../../../tokens/palette-role';
import { createUiTheme } from '../../../../tokens/theme';
import { Card } from '../../../layout/Card';
import { Avatar } from '../../Avatar';
import { Chip } from '../Chip';
import type { ChipColor } from '../Chip.types';

const css = (color: string): string => (color.startsWith('#') ? hexToRgb(color) : color);

const show = (mode: 'light' | 'dark', color: ChipColor) => {
  const own = createUiTheme({ mode });
  render(
    <ThemeProvider theme={createTheme(muiThemeOptionsFrom(own))}>
      <Chip label="Etiqueta" color={color} avatar={<span data-testid="letter">A</span>} deletable onDelete={() => undefined} onClick={() => undefined} />
    </ThemeProvider>,
  );
  const chip = screen.getByTestId('chip');
  const colorOf = (selector: string) => getComputedStyle(chip.querySelector(selector) as Element).color;
  return { own, chip, colorOf };
};

describe('the one ink of a filled chip', () => {
  it.each([
    ['light', 'warning'],
    ['light', 'info'],
    ['dark', 'danger'],
  ] as const)('%s %s holds the declared ratio', (mode, color) => {
    const { own, chip, colorOf } = show(mode, color);
    const ink = solidRole(own, own.palette[color]).contrastText;
    const { color: painted, backgroundColor } = getComputedStyle(chip);
    expect(getContrastRatio(painted, backgroundColor)).toBeGreaterThanOrEqual(4.5);
    expect(painted).toBe(css(ink));
    expect(colorOf('.MuiChip-avatar')).toBe(css(ink));
    expect(colorOf('.MuiChip-deleteIcon')).toBe(alpha(ink, 0.7));
  });

  it.each(['primary', 'secondary', 'success', 'danger'] as const)('a light %s one already holds, and keeps the role\'s ink', (color) => {
    const { own, chip, colorOf } = show('light', color);
    const role = own.palette[color];
    expect(getComputedStyle(chip).color).toBe(css(role.contrastText));
    expect(colorOf('.MuiChip-avatar')).toBe(css(role.contrastText));
  });
});

/** The value a browser paints: jsdom takes the last rule, a browser the most specific one. */
const winning = (element: Element, property: string): string => {
  const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]) as CSSStyleRule[];
  const weight = (rule: CSSStyleRule): number => rule.selectorText.split('.').length;
  const own = rules.filter((rule) => rule.style?.getPropertyValue(property) && element.matches(rule.selectorText));
  return own.reduce((best, rule) => (weight(rule) >= weight(best) ? rule : best)).style.getPropertyValue(property);
};

describe('an Avatar inside a chip', () => {
  const inChip = (mode: 'light' | 'dark', color: ChipColor, variant: 'filled' | 'soft' | 'outlined') => {
    const own = createUiTheme({ mode });
    render(
      <ThemeProvider theme={createTheme(muiThemeOptionsFrom(own))}>
        <Chip label="Etiqueta" color={color} variant={variant} avatar={<Avatar fallback="AB" />} />
      </ThemeProvider>,
    );
    const avatar = screen.getByText('AB').parentElement as Element;
    return { own, ink: css(winning(avatar, 'color')), fill: css(winning(avatar, 'background-color')) };
  };

  it.each([
    ['light', 'success', 'filled'],
    ['light', 'neutral', 'soft'],
    ['dark', 'danger', 'outlined'],
  ] as const)('keeps the ink of its own fill: %s %s %s', (mode, color, variant) => {
    const { own, ink, fill } = inChip(mode, color, variant);
    expect(fill).toBe(css(own.palette.primary.main));
    expect(ink).toBe(css(own.palette.primary.contrastText));
  });

  it('keeps the pair MUI states in a primary chip', () => {
    const { own, ink, fill } = inChip('light', 'primary', 'filled');
    expect(getContrastRatio(ink, fill)).toBeGreaterThanOrEqual(own.contrast.text);
    expect(fill).not.toBe(css(own.palette.primary.main));
  });

  it('a letter\'s ground stands on a fill the gradient Card moved, and reads', () => {
    render(
      <ThemeProvider theme={createTheme(muiThemeOptionsFrom(createUiTheme({ mode: 'dark' })))}>
        <Card variant="gradient"><Chip label="Etiqueta" color="primary" avatarSrc="x.png" /></Card>
      </ThemeProvider>,
    );
    const chip = screen.getByTestId('chip');
    const { color, backgroundColor } = getComputedStyle(chip.querySelector('.MuiChip-avatar') as Element);
    expect(getContrastRatio(backgroundColor, getComputedStyle(chip).backgroundColor)).toBeGreaterThanOrEqual(3);
    expect(getContrastRatio(color, backgroundColor)).toBeGreaterThanOrEqual(4.5);
  });
});
