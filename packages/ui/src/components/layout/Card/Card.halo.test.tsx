import { alpha, createTheme } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Card } from './Card';
import type { CardProps } from './Card.types';
import { breathingHalo } from '../../../box-extras';
import { rem } from '../../../tokens/relative';

const theme = createTheme();
const { main } = theme.palette.error;
const halo = breathingHalo('danger');
const card = () => screen.getByTestId('card');
const show = (props: Partial<CardProps> = {}) => render(<Card halo={halo} {...props} dataTestId="card">words</Card>);

/** Every CSS rule emotion wrote: jsdom computes no media query and no hover, so a rule is read as written. */
const allCss = (): string => Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('').replaceAll(', ', ',');
const rulesOf = (after = ''): string =>
  [...card().classList].flatMap((name) => allCss().match(new RegExp(`(@media[^{]+\\{)?\\.${name}${after}\\{[^}]*\\}\\}?`, 'gu')) ?? []).join('');
/** The value that wins among a rule's declarations of `name`. */
const last = (rule: string, name: string) => rule.split(/[{;}]/u).filter((line) => line.startsWith(`${name}:`)).at(-1)?.slice(name.length + 1);
const frames = (): string => {
  const name = /animation:([\w-]+) 1600ms/u.exec(rulesOf())?.[1] ?? 'none';
  const start = allCss().indexOf(`@keyframes ${name}{`);
  return allCss().slice(start, allCss().indexOf('}}', start) + 2);
};
const tight = (css: string) => css.replaceAll(', ', ',');

describe('Card (web): halo', () => {
  it('is never an attribute of the element, and draws nothing when it is left out', () => {
    show();
    expect(card().getAttributeNames()).not.toContain('halo');
    show({ halo: undefined, dataTestId: 'plain' });
    expect(screen.getAllByTestId('card')).toHaveLength(2);
    const plain = screen.getAllByTestId('card')[1]!;
    expect(getComputedStyle(plain).animation).toBe('');
  });

  it('breathes in the halo\'s colour, as a Box does', () => {
    show({ variant: 'outlined' });
    expect(tight(frames())).toContain(tight(`50%{box-shadow:0 0 0 ${rem(theme, 5)} ${alpha(main, 0.45)};}`));
  });

  it('gives the card\'s border its colour, at the border\'s own width', () => {
    show({ variant: 'outlined' });
    expect(card()).toHaveStyle({ borderTopColor: main, borderLeftColor: main, borderTopWidth: '1px' });
  });

  it('wins over an accent\'s edge, whose width stays', () => {
    show({ accent: 'info' });
    expect(card()).toHaveStyle({ borderLeftColor: main, borderTopColor: main, borderLeftWidth: rem(theme, 4) });
  });

  it('keeps the border in its colour under the pointer', () => {
    show({ variant: 'outlined', interactive: true });
    expect(last(rulesOf(':hover'), 'border-color')).toBe(main);
    expect(rulesOf(':hover')).toContain('transform:');
  });

  it('is still drawn under the pointer where a card brings a shadow of its own there', () => {
    show({ glow: true, interactive: true });
    expect(rulesOf(':hover')).toContain('animation:');
  });

  it.each([
    ['the paper\'s', {}, 'var(--Paper-shadow)'],
    ['a glow\'s', { glow: true }, tight(alpha(theme.palette.primary.main, 0.3))],
  ] as const)('keeps %s shadow under the ring', (_name, props, own) => {
    show(props);
    expect(frames().split(own)).toHaveLength(3);
  });

  it('writes no shadow under the ring of a card that has none', () => {
    show({ variant: 'outlined' });
    expect(frames()).not.toContain('none');
    expect(frames()).not.toContain('var(');
  });

  it('leaves the last word to the caller\'s sx', () => {
    show({ variant: 'outlined', sx: { borderColor: 'rgb(1, 2, 3)', borderLeftColor: 'rgb(1, 2, 3)' } });
    expect(card()).toHaveStyle({ borderLeftColor: 'rgb(1, 2, 3)' });
  });
});
