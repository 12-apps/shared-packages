import { alpha, createTheme } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box';
import { BOX_BASE_KEYS } from './Box.base';
import { breathingHalo } from '../../../box-extras';
import { rem } from '../../../tokens/relative';

const theme = createTheme();
const box = () => screen.getByTestId('box');
const REDUCED = '@media (prefers-reduced-motion: reduce){';

/** Every CSS rule emotion wrote: jsdom computes no media query, so a rule is read as written. */
const allCss = (): string => Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('');
/** The rules of this element's own classes, each with the at-rule around it. */
const rulesOf = (element: HTMLElement): string[] =>
  [...element.classList].flatMap((name) => allCss().match(new RegExp(`(@media[^{]+\\{)?\\.${name}\\{[^}]*\\}\\}?`, 'gu')) ?? []);
const moving = () => rulesOf(box()).filter((rule) => rule.includes('animation:') && !rule.startsWith('@media'));
const still = () => rulesOf(box()).filter((rule) => rule.startsWith(REDUCED));
/** The keyframes the box's own animation names. */
const frames = (): string => {
  const name = moving().join('').match(/animation:([\w-]+) 1600ms/u)?.[1] ?? 'none';
  const start = allCss().indexOf(`@keyframes ${name}{`);
  return allCss().slice(start, allCss().indexOf('}}', start) + 2);
};

describe('Box (web): halo', () => {
  it('is one of the box\'s own props, never an attribute of the element', () => {
    render(<Box halo={breathingHalo('danger')} dataTestId="box" />);
    expect(BOX_BASE_KEYS).toContain('halo');
    expect(box().getAttributeNames()).not.toContain('halo');
  });

  it('writes no animation without the prop', () => {
    render(<Box dataTestId="box" />);
    expect(moving()).toEqual([]);
    expect(still()).toEqual([]);
  });

  it.each([
    ['danger', theme.palette.error.main],
    ['warning', theme.palette.warning.main],
  ] as const)('breathes in %s, 2px at 15%% to 5px at 45%% and back, for as long as it is there', (color, ink) => {
    render(<Box halo={breathingHalo(color)} dataTestId="box" />);
    expect(moving()).toHaveLength(1);
    expect(moving()[0]).toMatch(/animation:[\w-]+ 1600ms ease-in-out infinite;/u);
    expect(frames()).toContain(`0%,100%{box-shadow:0 0 0 ${rem(theme, 2)} ${alpha(ink, 0.15)};}`);
    expect(frames()).toContain(`50%{box-shadow:0 0 0 ${rem(theme, 5)} ${alpha(ink, 0.45)};}`);
  });

  it('stands still at 3px and 35% for a person who asked for less motion', () => {
    render(<Box halo={breathingHalo('danger')} dataTestId="box" />);
    expect(still()).toHaveLength(1);
    expect(still()[0]).toContain('animation:none;');
    expect(still()[0]).toContain(`box-shadow:0 0 0 ${rem(theme, 3)} ${alpha(theme.palette.error.main, 0.35)};`);
  });

  it('keeps the box\'s own shadow under every frame and under the still ring', () => {
    render(<Box halo={breathingHalo('warning')} shadow="sm" dataTestId="box" />);
    const own = getComputedStyle(box()).boxShadow;
    expect(own).toContain('1px 4px');
    // The space after a comma is the CSS writer's own.
    const tight = (css: string) => css.replaceAll(', ', ',');
    expect(tight(frames()).split(`,${tight(own)};`)).toHaveLength(3);
    expect(tight(still()[0] ?? '')).toContain(`,${tight(own)};`);
  });

  it('leaves the border and the outline to their own props', () => {
    render(<Box halo={breathingHalo('danger')} bordered borderColor="danger" borderWidth={2} outline={{ width: 3 }} dataTestId="box" />);
    expect(box()).toHaveStyle({ borderWidth: '2px', outlineWidth: '3px' });
  });

  it('is drawn instead of a doneRing on the same box', () => {
    render(<Box halo={breathingHalo('danger')} doneRing dataTestId="box" />);
    expect(moving()).toHaveLength(1);
    expect(rulesOf(box()).join('')).not.toContain('750ms');
  });
});
