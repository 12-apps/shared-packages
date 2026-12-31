import { createTheme, ThemeProvider, type Theme } from '@mui/material/styles/index.js';
import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { BoxButton, type BoxButtonProps } from './index';
import { BOX_BUTTON_SHADE } from './BoxButton.metrics';
import { useHover } from '../Box/box-hover';

/** Box's own hover runs as it is, and each call is kept. */
vi.mock('../Box/box-hover', { spy: true });

/** Every CSS rule emotion wrote (it keeps them across tests, so a search is by the element's own classes): jsdom computes neither a media query nor `:hover`. */
const allCss = (): string => Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('');
/** The rules of the element's own classes that write a `filter`, each with the at-rule around it. */
const filtersOf = (element: HTMLElement): string[] =>
  [...element.classList]
    .flatMap((name) => allCss().match(new RegExp(`(@media[^{]+\\{)?\\.${name}[^{]*\\{[^}]*\\}\\}?`, 'gu')) ?? [])
    .filter((rule) => rule.includes('filter:'));

const light = createTheme({ palette: { mode: 'light' } });
const dark = createTheme({ palette: { mode: 'dark' } });

/** One button under a theme. */
function draw(theme: Theme, props: BoxButtonProps): HTMLElement {
  render(
    <ThemeProvider theme={theme}>
      <BoxButton type="button" {...props} dataTestId="button" />
    </ThemeProvider>,
  );
  return screen.getByTestId('button');
}

describe('BoxButton (web): hover="shade"', () => {
  it('shade dims by 0.97 in light', () => {
    const [rule] = filtersOf(draw(light, { hover: 'shade' }));
    expect(rule).toContain(':hover:not(:disabled){');
    expect(rule).toContain(';filter:brightness(0.97);}');
    expect(BOX_BUTTON_SHADE.light).toBe(0.97);
  });

  it('shade lights by 1.15 in dark', () => {
    const [rule] = filtersOf(draw(dark, { hover: 'shade' }));
    expect(rule).toContain(':hover:not(:disabled){');
    expect(rule).toContain(';filter:brightness(1.15);}');
    expect(BOX_BUTTON_SHADE.dark).toBe(1.15);
  });

  it('nothing under hover: none', () => {
    const button = draw(light, { hover: 'shade' });
    const rules = filtersOf(button);
    expect(rules).toHaveLength(1);
    expect(rules[0]?.startsWith('@media (hover: hover){')).toBe(true);
    // At rest (and where no pointer hovers) the button computes no filter.
    expect(getComputedStyle(button).filter).toBe('');
  });

  it('nothing on a disabled button', () => {
    const button = draw(light, { hover: 'shade', disabled: true });
    expect(button).toBeDisabled();
    // The one rule that shades excludes `:disabled`; there is no other.
    expect(filtersOf(button).every((rule) => rule.includes(':hover:not(:disabled){'))).toBe(true);
    expect(getComputedStyle(button).filter).toBe('');
  });

  it('shade keeps a raised ground on the host\'s raised', () => {
    const host = createTheme({ palette: { mode: 'light' }, uiSurfaces: { raised: 'rgb(10, 20, 30)', borderOnSunken: 'rgb(4, 5, 6)' } });
    const button = draw(host, { hover: 'shade', bg: 'raised', bordered: true, borderColor: 'on-sunken' });
    expect(getComputedStyle(button).backgroundColor).toBe('rgb(10, 20, 30)');
    expect(getComputedStyle(button).borderTopColor).toBe('rgb(4, 5, 6)');
    // The hover rule holds the filter alone: the ground and the edge stay the host's.
    expect(filtersOf(button).join('')).not.toMatch(/background|border/u);
  });

  it('hover reaches no DOM attribute', () => {
    const button = draw(light, { hover: 'shade' });
    expect(button.getAttributeNames()).not.toContain('hover');
  });

  it('hover="shade" is the button\'s own: it never turns the hover of Box on', () => {
    const button = draw(light, { hover: 'shade', bg: 'paper', bordered: true, borderColor: 'primary' });
    const rest = [button.className, getComputedStyle(button).backgroundColor, getComputedStyle(button).borderTopColor];
    fireEvent.pointerEnter(button, { pointerType: 'mouse' });
    expect([button.className, getComputedStyle(button).backgroundColor, getComputedStyle(button).borderTopColor]).toEqual(rest);
    // Box hears no `hover` at all: a word it does not know would change nothing on screen, and still be a leak.
    const heard = vi.mocked(useHover).mock.lastCall?.[0];
    expect(heard).toMatchObject({ bg: 'paper' });
    expect(heard).not.toHaveProperty('hover');
  });

  it('a caller\'s sx still wins', () => {
    const own = { '@media (hover: hover)': { '&:hover:not(:disabled)': { filter: 'none' } } };
    const button = draw(light, { hover: 'shade', bg: 'paper', sx: [{ backgroundColor: 'rgb(1, 2, 3)' }, own] });
    expect(getComputedStyle(button).backgroundColor).toBe('rgb(1, 2, 3)');
    const css = filtersOf(button).join('');
    expect(css.indexOf('filter:brightness(0.97)')).toBeGreaterThanOrEqual(0);
    expect(css.indexOf('filter:none')).toBeGreaterThan(css.indexOf('filter:brightness(0.97)'));
  });

  it('unset writes no hover style', () => {
    const button = draw(light, { bg: 'paper', bordered: true });
    expect(filtersOf(button)).toEqual([]);
    const own = [...button.classList].flatMap((name) => allCss().split(name).slice(1).map((rest) => rest.slice(0, 20)));
    expect(own.some((rest) => rest.startsWith(':hover'))).toBe(false);
  });
});
