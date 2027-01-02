/** What both `Menubar`s are read on: every variant in every colour, with a logo, an item, a menu's item and an end content (FUT-8241). */
import type * as React from 'react';
import { describe, expect, it } from 'vitest';

import { readIn, SETTINGS, type Shell } from '../../../../test-utils/__tests__/contrast-grid';
import { COLOR_VALUES } from '../../../../tokens/scales';
import type { MenubarBaseProps, MenubarItem } from '../Menubar.base';

export type Bar = React.ComponentType<MenubarBaseProps>;
type Look = Partial<MenubarBaseProps>;

export const ITEMS: MenubarItem[] = [
  { id: 'file', label: 'File', children: [{ id: 'new', label: 'New' }] },
  { id: 'help', label: 'Help' },
];

const inEach = (name: string, look: Look, colours: readonly (typeof COLOR_VALUES)[number][] = COLOR_VALUES): Record<string, Look> =>
  Object.fromEntries(colours.map((color) => [`${name} ${color}`, { ...look, color }]));

/** The bars with a ground of their own. */
export const FILLED: Record<string, Look> = {
  ...inEach('default', {}),
  ...inEach('blended gradient', { variant: 'gradient', gradient: true }),
  ...inEach('plain gradient', { variant: 'gradient' }),
  'loading primary': { color: 'primary', loading: true },
};
/** The bars that let what lies around them through. */
export const SEE_THROUGH: Record<string, Look> = {
  ...inEach('transparent', { transparent: true }, ['neutral', 'primary', 'danger']),
  'transparent bordered': { transparent: true, variant: 'bordered', color: 'secondary' },
  glass: { variant: 'glass' },
  'thin glass': { variant: 'glass', glass: true },
  'thin vertical glass': { variant: 'glass', glass: true, orientation: 'vertical' },
  'sticky thin glass with effects': { variant: 'glass', glass: true, sticky: true, glow: true, pulse: true, blur: true, color: 'primary' } as Look,
  'loading, thin glass': { variant: 'glass', glass: true, loading: true },
};

/** Each of `looks`, with `endContent` at its end. */
export const barDraws = (Menubar: Bar, looks: Record<string, Look>, endContent: React.ReactNode = 'End'): Record<string, React.ReactElement> =>
  Object.fromEntries(Object.entries(looks).map(([name, look]) => [name, <Menubar key={name} ariaLabel={name} items={ITEMS} logo="Logo" endContent={endContent} {...look} />]));

/** The bars a control of the library's own is hung on: a filled one in two colours, both ends of a gradient, and the glass. */
export const HOLDING: Record<string, Look> = {
  'default primary': { color: 'primary' },
  'default warning': { color: 'warning' },
  'blended gradient secondary': { variant: 'gradient', gradient: true, color: 'secondary' },
  'blended gradient danger': { variant: 'gradient', gradient: true, color: 'danger' },
  'thin glass': { variant: 'glass', glass: true },
  'transparent primary': { transparent: true, color: 'primary' },
};

/** A quiet `Button` at the bar's end reads at the theme's number, or as well as the same one with no bar around it: what it loses alone, and under its own wash, is the Button's. Its ink keeps a trace of its hue, which black itself has not. */
export const readsAsWellAsAlone = (shell: Shell, Menubar: Bar, buttons: React.ReactElement): void => {
  describe.each(SETTINGS)('a quiet Button at the end of a bar, $name', (setting) => {
    it.each(Object.keys(shell.places))('reads on the %s as well as it does alone', (place) => {
      const rows = readIn(shell, setting, place, { alone: buttons, ...barDraws(Menubar, HOLDING, buttons) }).filter(({ draw, words }) => words === 'Group' || !draw.includes('hover'));
      const alone = new Map(rows.filter(({ draw }) => draw.startsWith('alone')).map(({ words, ratio }) => [words, ratio]));
      const inBars = rows.filter(({ draw, words }) => !draw.startsWith('alone') && alone.has(words));
      expect(inBars.length).toBeGreaterThanOrEqual(Object.keys(HOLDING).length * alone.size * 2);
      const faint = inBars.filter(({ words, ratio, best }) => ratio < Math.min(setting.text, best - 0.05, alone.get(words) ?? 0) - 0.005);
      expect(faint.map(({ draw, words, ratio, ink, grounds }) => `${draw} "${words}" ${ratio.toFixed(2)}: ${ink} on ${grounds.join(' / ')}`)).toEqual([]);
    });
  });
};
