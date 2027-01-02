import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import * as extras from '../../../button-extras/index.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { blend, getContrastRatio } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import { buttonPalette } from './Button.metrics';
import { Button, paintFor } from './Button.native';

/** The native half of `paperGround`: the paper at rest, the washed paper under a finger, one ink on both. */

const { paperGround } = extras;
const COLORS = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;
afterEach(cleanup);

describe.each(['light', 'dark'] as const)('Button on its own paper (native), %s', (mode) => {
  const theme = createUiTheme({ mode });
  const paper = theme.palette.background.paper;
  const paints = (variant: 'outline' | 'text' | 'solid', color: (typeof COLORS)[number], wash?: number) => {
    const palette = buttonPalette(theme, color);
    const own = paintFor(theme, variant, color, palette, false);
    return { palette, own, held: paperGround({ wash })(theme, variant, color === 'neutral', palette, own).paint };
  };

  it.each(COLORS)('%s: the paper, the washed paper, and one label that makes 4.5:1 on both', (color) => {
    const { palette, own, held } = paints('outline', color);
    const washed = blend(paper, color === 'neutral' ? theme.palette.text.primary : palette.main, 0.1);
    expect(held.container).toEqual({ ...own.container, backgroundColor: paper });
    expect(held.pressed).toEqual({ ...own.pressed, backgroundColor: washed });
    for (const fill of [paper, washed]) expect(getContrastRatio(String(held.label.color), fill)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(COLORS)('%s: one label that makes the 7 a theme declares, on both', (color) => {
    const strict = createUiTheme({ mode, contrast: { text: 7 } });
    const palette = buttonPalette(strict, color);
    const { label, container, pressed } = paperGround()(strict, 'outline', color === 'neutral', palette, paintFor(theme, 'outline', color, buttonPalette(theme, color), false)).paint;
    for (const fill of [container.backgroundColor, pressed.backgroundColor]) expect(getContrastRatio(String(label.color), String(fill))).toBeGreaterThanOrEqual(7);
  });

  it('presses with the wash it is told, never more than the label is held under', () => {
    const main = buttonPalette(theme, 'primary').main;
    expect(paints('outline', 'primary', 0.08).held.pressed.backgroundColor).toBe(blend(paper, main, 0.08));
    expect(paints('outline', 'primary', 0.5).held.pressed.backgroundColor).toBe(blend(paper, main, 0.1));
  });

  it.each(['text', 'solid'] as const)('hands a %s button its own paint', (variant) => {
    const { own, held } = paints(variant, 'primary');
    expect(held).toBe(own);
  });
});

describe('Button on its own paper (native), rendered', () => {
  it('is filled with the paper', () => {
    const theme = createUiTheme({ mode: 'light' });
    render(
      <UiProvider theme={theme}>
        <Button variant="outline" ground={paperGround()} dataTestId="b">Reabrir</Button>
      </UiProvider>,
    );
    expect(getComputedStyle(screen.getByTestId('b')).backgroundColor).toBe('rgb(255, 255, 255)');
  });

  it('keeps its own colours on a paper nobody can measure', () => {
    const light = createUiTheme({ mode: 'light' });
    const theme = { ...light, palette: { ...light.palette, background: { ...light.palette.background, paper: 'var(--paper)' } } };
    const palette = buttonPalette(light, 'primary');
    const own = paintFor(light, 'outline', 'primary', palette, false);
    const told = paperGround()(theme, 'outline', false, palette, own);
    expect(told.paint).toBe(own);
    expect(told.notice.props).toEqual({ color: 'var(--paper)' });
  });
});
