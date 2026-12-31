import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import * as extras from '../../../button-extras';
import { alpha, createTheme, ThemeProvider } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { createUiTheme } from '../../../tokens/theme';
import { emittedCss } from '../../layout/SettingCard/__tests__/emitted-css';
import { Button } from './Button';
import { paperWash } from './Button.paper';
import type { ButtonProps } from './Button.types';

/** The web half of `paperGround`: an outline button that brings its own paper. */

const { paperGround } = extras;
afterEach(cleanup);

const css = (props: Partial<ButtonProps>, mode: 'light' | 'dark' = 'light'): string => {
  render(
    <ThemeProvider theme={createTheme(muiThemeOptionsFrom(createUiTheme({ mode })))}>
      <Button variant="outline" dataTestId="b" {...props}>
        Reabrir
      </Button>
    </ThemeProvider>,
  );
  const written = emittedCss(screen.getByTestId('b')).replace(/css-[a-z0-9]+-/gu, '').replace(/\s+/gu, '');
  cleanup();
  return written;
};
const hoversOf = (written: string): string[] => [...written.matchAll(/:hover\{([^}]*)/gu)].map(([, rule = '']) => rule).filter((rule) => rule.includes('background-color'));
/** What the last plain `:hover` rule says: the one that wins. */
const hoverOf = (written: string): string => hoversOf(written).at(-1) ?? '';
/** The first rule: the button nobody touches. */
const restOf = (rules: string): string => rules.split('}')[0] ?? '';
const flat = (color: string): string => color.replace(/\s+/gu, '');

describe.each(['light', 'dark'] as const)('Button on its own paper (web), %s', (mode) => {
  const { palette } = createTheme(muiThemeOptionsFrom(createUiTheme({ mode })));
  const paper = flat(palette.background.paper);

  it('fills the outline with the paper, and keeps it under the hover', () => {
    const written = css({ ground: paperGround() }, mode);
    const tint = flat(alpha(palette.primary.main, 0.1));
    expect(written).toContain(`background-color:${paper}`);
    expect(hoverOf(written)).toContain(`background-color:${paper}`);
    expect(hoverOf(written)).toContain(`background-image:linear-gradient(${tint},${tint})`);
  });

  it('is filled at rest too, where a plain outline is not', () => {
    expect(restOf(css({ ground: paperGround() }, mode))).toContain(`background-color:${paper}`);
    expect(restOf(css({}, mode))).not.toContain(`background-color:${paper}`);
  });

  it('lays the wash it is told', () => {
    expect(hoverOf(css({ ground: paperGround({ wash: 0.08 }) }, mode))).toContain(flat(alpha(palette.primary.main, 0.08)));
  });

  it('keeps the label and the edge the outline chose, at rest and hovered', () => {
    const parts = (rule: string): string[] => rule.split(';').filter((line) => /^(color|border-color):/u.test(line));
    const own = hoversOf(css({}, mode)).find((rule) => rule.includes('border-color')) ?? '';
    expect(parts(own)).toHaveLength(2);
    expect(parts(hoverOf(css({ ground: paperGround() }, mode)))).toEqual(parts(own));
  });

  it('washes a neutral outline in the text ink it writes in', () => {
    expect(hoverOf(css({ color: 'neutral', ground: paperGround() }, mode))).toContain(flat(alpha(palette.text.primary, 0.1)));
  });
});

describe('Button on its own paper (web)', () => {
  const main = createTheme(muiThemeOptionsFrom(createUiTheme({ mode: 'light' }))).palette.primary.main;

  it.each([
    [0.5, 0.1],
    [-1, 0],
  ])('draws a wash of %s as %s, all the label is held under', (asked, drawn) => {
    expect(hoverOf(css({ ground: paperGround({ wash: asked }) }))).toContain(flat(alpha(main, drawn)));
  });

  it('never hands on a share under zero', () => {
    expect(paperWash({ wash: -1 })).toBe(0);
  });

  it.each(['solid', 'text', 'ghost', 'glass', 'gradient'] as const)('leaves a %s button as it was', (variant) => {
    expect(css({ variant, ground: paperGround() })).toBe(css({ variant }));
  });

  it('leaves the held look of a busy form over it', () => {
    expect(css({ progress: { label: 'Enviando', fraction: 0.4 }, ground: paperGround() })).toMatch(/linear-gradient\((?!.*linear-gradient\().*cursor:progress/su);
  });
});
