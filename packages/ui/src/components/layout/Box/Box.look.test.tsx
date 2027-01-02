import { alpha, createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, expectTypeOf, it } from 'vitest';

import { Box } from './Box';
import { BOX_BASE_KEYS } from './Box.base';
import type { BoxShadow } from './box-look';
import { breathingHalo } from '../../../box-extras';
import { surfaces } from '../../../tokens/surfaces';
import { RowButton } from '../RowButton/RowButton';
import type { TargetCardBaseProps } from '../TargetCard/TargetCard.base';

const theme = createTheme();
/** A host whose black is its own dark ink, by day and by night. */
const branded = (mode: 'light' | 'dark') => createTheme({ palette: { mode, common: { black: '#1b0f14' }, background: { paper: mode === 'dark' ? '#221a1d' : '#fffaf5' } } });
const box = () => screen.getByTestId('box');
const allCss = (): string => Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('');
/** Every rule of the element's own classes, as emotion wrote it (jsdom drops a gradient and reads no media query). */
const rulesOf = (element: HTMLElement): string =>
  [...element.classList].flatMap((name) => allCss().match(new RegExp(`(@media[^{]+\\{)?\\.${name}\\{[^}]*\\}\\}?`, 'gu')) ?? []).join('\n');

/** FUT-8509: the look props of the web `Box`, set and unset. */
describe('Box (web): shadow', () => {
  it.each<[BoxShadow, string, number]>([
    ['xs', '0 1px 2px', 0.05],
    ['sm', '0 1px 4px', 0.2],
    ['md-tight', '0 2px 6px', 0.18],
    ['md-faint', '0 2px 8px', 0.08],
    ['md-soft', '0 2px 8px', 0.2],
    ['md', '0 2px 8px', 0.22],
    ['md-strong', '0 2px 8px', 0.25],
    ['md-left', '-2px 0 6px', 0.22],
    ['md-right', '2px 0 6px', 0.22],
    ['lg', '0 12px 18px', 0.3],
  ])('draws %s as %s at %d of the black, on a Box and on a RowButton', (shadow, shape, strength) => {
    render(
      <>
        <Box shadow={shadow} dataTestId="box" />
        <RowButton shadow={shadow} onClick={() => undefined} aria-label="Abrir" dataTestId="row" />
      </>,
    );
    const drawn = `box-shadow:${shape} ${alpha('#000', strength)};`;
    expect(rulesOf(box())).toContain(drawn);
    expect(rulesOf(screen.getByTestId('row'))).toContain(drawn);
    expect(box()).not.toHaveAttribute('shadow');
  });

  it('states a box flat with none, and keeps the frames of a halo over it whole', () => {
    render(<><Box shadow="none" dataTestId="box" /><Box shadow="none" halo={breathingHalo('warning')} dataTestId="halo" /><Box dataTestId="unset" /></>);
    expect(rulesOf(box())).toContain('box-shadow:none;');
    expect(rulesOf(screen.getByTestId('unset'))).not.toContain('box-shadow');
    expect(allCss()).not.toMatch(/box-shadow:[^;]*,\s*none/u);
  });

  it.each(['light', 'dark'] as const)('takes the host\'s own black in %s, on a Box and on a RowButton', (mode) => {
    render(
      <ThemeProvider theme={branded(mode)}>
        <Box shadow="md" dataTestId="box" />
        <RowButton shadow="md" onClick={() => undefined} aria-label="Abrir" dataTestId="row" />
      </ThemeProvider>,
    );
    const ink = alpha('#1b0f14', 0.22);
    expect(getComputedStyle(box()).boxShadow).toContain(ink);
    expect(getComputedStyle(screen.getByTestId('row')).boxShadow).toContain(ink);
  });

  it.each(['light', 'dark'] as const)('takes the host\'s body ink in %s with shadowColor, and draws nothing with no shadow', (mode) => {
    const theme = branded(mode);
    render(
      <ThemeProvider theme={theme}>
        <Box shadow="lg" shadowColor="text" dataTestId="box" />
        <Box shadowColor="text" dataTestId="unlit" />
      </ThemeProvider>,
    );
    expect(getComputedStyle(box()).boxShadow).toBe(`0 12px 18px ${alpha(theme.palette.text.primary, 0.3)}`);
    expect(getComputedStyle(screen.getByTestId('unlit')).boxShadow).toBe('');
  });

  it('stays under the doneRing, in every frame of it', () => {
    render(<Box shadow="xs" doneRing dataTestId="box" />);
    const name = /animation:([\w-]+) /u.exec(rulesOf(box()))?.[1];
    const css = allCss();
    const start = css.indexOf(`@keyframes ${name}{`);
    const frames = css.slice(start, css.indexOf('}}', start));
    expect(frames.split(`0 1px 2px ${alpha('#000', 0.05)}`)).toHaveLength(4);
    expect(frames).not.toContain('none');
  });

  it('unset writes no shadow', () => {
    render(
      <>
        <Box bg="paper" bordered dataTestId="box" />
        <RowButton onClick={() => undefined} aria-label="Abrir" dataTestId="row" />
      </>,
    );
    expect(rulesOf(box())).not.toContain('box-shadow');
    expect(rulesOf(screen.getByTestId('row'))).not.toContain('box-shadow');
  });
});

describe('Box (web): cursor zoom-in', () => {
  it('draws the magnifier on a Box and over a RowButton\'s own pointer', () => {
    render(
      <>
        <Box cursor="zoom-in" dataTestId="box" />
        <RowButton cursor="zoom-in" onClick={() => undefined} aria-label="Ampliar" dataTestId="row" />
        <RowButton onClick={() => undefined} aria-label="Abrir" dataTestId="plain" />
      </>,
    );
    expect(box()).toHaveStyle({ cursor: 'zoom-in' });
    expect(screen.getByTestId('row')).toHaveStyle({ cursor: 'zoom-in' });
    expect(screen.getByTestId('plain')).toHaveStyle({ cursor: 'pointer' });
  });
});

describe('Box (web): cursor help', () => {
  it('draws the question mark on a Box', () => {
    render(<Box cursor="help" dataTestId="box" />);
    expect(box()).toHaveStyle({ cursor: 'help' });
  });
});

describe('Box (web): cursor not-allowed', () => {
  it('draws on a Box and stays on a RowButton that is disabled', () => {
    render(
      <>
        <Box cursor="not-allowed" dataTestId="box" />
        <RowButton cursor="not-allowed" disabled onClick={() => undefined} aria-label="Ocupado" dataTestId="row" />
        <RowButton cursor="pointer" disabled onClick={() => undefined} aria-label="Parado" dataTestId="plain" />
      </>,
    );
    expect(box()).toHaveStyle({ cursor: 'not-allowed' });
    expect(screen.getByTestId('row')).toHaveStyle({ cursor: 'not-allowed' });
    expect(screen.getByTestId('plain')).toHaveStyle({ cursor: 'default' });
  });
});

describe('Box (web): bgFade', () => {
  const fade = (ground: string): string => `linear-gradient(180deg, ${alpha(ground, 0)}, ${alpha(ground, 0.93)} 40%, ${ground} 78%)`;

  it.each(['light', 'dark'] as const)('fades each surface in from the top, over no flat colour, in %s', (mode) => {
    const host = branded(mode);
    const { rerender } = render(<div />);
    const grounds = { default: host.palette.background.default, paper: host.palette.background.paper, raised: surfaces(host).raised, sunken: surfaces(host).sunken };
    for (const [bg, ground] of Object.entries(grounds)) {
      rerender(<ThemeProvider theme={host}><Box bg={bg as keyof typeof grounds} bgFade dataTestId="box" /></ThemeProvider>);
      expect(rulesOf(box())).toContain(`background-image:${fade(ground)};`);
      expect(box()).toHaveStyle({ backgroundColor: 'rgba(0, 0, 0, 0)' });
      expect(box().getAttributeNames().map((name) => name.toLowerCase())).not.toContain('bgfade');
    }
  });

  it('runs under the border too, so a bordered box has no solid line on top and no clear one below', () => {
    render(<><Box bg="paper" bgFade bordered dataTestId="box" /><Box bg="paper" bordered dataTestId="unset" /></>);
    expect(rulesOf(box())).toContain('background-origin:border-box;');
    expect(rulesOf(screen.getByTestId('unset'))).not.toContain('background-origin');
  });

  it('changes nothing without a surface, under a tint, or unset', () => {
    render(
      <>
        <Box bgFade dataTestId="no-ground" />
        <Box bgFade bg="primary" dataTestId="palette" />
        <Box bgFade bg="paper" tint={{ color: 'primary', alpha: 0.1 }} dataTestId="tint" />
        <Box bg="paper" dataTestId="box" />
      </>,
    );
    for (const id of ['no-ground', 'palette', 'tint', 'box']) expect(rulesOf(screen.getByTestId(id))).not.toContain('background-image');
    expect(screen.getByTestId('palette')).toHaveStyle({ backgroundColor: theme.palette.primary.main });
    expect(box()).toHaveStyle({ backgroundColor: theme.palette.background.paper });
  });

  it('is a Box\'s alone: its keys are the box\'s, and a RowButton refuses it', () => {
    expect(BOX_BASE_KEYS).toEqual(expect.arrayContaining(['shadow', 'bgFade']));
    // @ts-expect-error the fading ground is a Box's
    render(<RowButton onClick={() => undefined} aria-label="Abrir" bgFade />);
    expect(screen.getByRole('button')).toBeInTheDocument();
    expectTypeOf<TargetCardBaseProps>().not.toHaveProperty('shadow');
    expectTypeOf<TargetCardBaseProps>().not.toHaveProperty('bgFade');
  });
});

describe('Box (web): grayscale faded', () => {
  it('is one filter, in place of the inert dim', () => {
    render(<><Box grayscale="faded" inert dataTestId="box" /><Box inert dataTestId="inert" /></>);
    expect(box()).toHaveStyle({ filter: 'opacity(0.4) grayscale(0.6)', userSelect: 'none' });
    expect(rulesOf(box())).not.toMatch(/[{;]opacity:/u);
    expect(screen.getByTestId('inert')).toHaveStyle({ opacity: String(theme.palette.action.disabledOpacity) });
  });

  it('keeps `true` as it was, and unset writes no filter', () => {
    render(<><Box grayscale dataTestId="box" /><Box dataTestId="unset" /></>);
    expect(box()).toHaveStyle({ filter: 'grayscale(1)' });
    expect(rulesOf(screen.getByTestId('unset'))).not.toContain('filter');
  });

  it('eases with transition="filter", 200ms, only where motion is welcome', () => {
    render(<Box transition="filter" dataTestId="box" />);
    expect(rulesOf(box())).toMatch(/@media \(prefers-reduced-motion: no-preference\)\{[^}]*transition:filter 200ms ease;/u);
  });
});
