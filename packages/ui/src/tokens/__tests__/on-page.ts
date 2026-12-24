import { expect } from 'vitest';

import { blend, decomposeColor } from '../color';
import { augmentColor, createUiTheme, type UiTheme, type UiThemeMode } from '../theme';
import { exactSeen } from './measure';

/** One label and what its state paints under it; `transparent` is the bare page. */
export interface Read {
  ink: string;
  over: string;
}

export const MODES: UiThemeMode[] = ['light', 'dark'];
export const ROLES = ['primary', 'secondary'] as const;
/** The default brand (`undefined`) and tenants of every lightness. */
export const SEEDS = [undefined, '#1565C0', '#D42B1F', '#0E9F6E', '#7ED957', '#808080', '#112233', '#F2C14E'];

const DEFAULTS = {
  light: { primary: '#6366F1', secondary: '#8B5CF6' },
  dark: { primary: '#818CF8', secondary: '#A78BFA' },
} as const;

/** The theme now, and the one this package built from the same seeds before it declared a contrast. */
export const themes = (mode: UiThemeMode, seed: string | undefined, text: number): { now: UiTheme; before: UiTheme } => {
  const seeds = seed ? { primary: seed, secondary: seed } : DEFAULTS[mode];
  const old = createUiTheme({ mode });
  return {
    now: createUiTheme({ mode, contrast: { text }, palette: seeds }),
    before: { ...old, palette: { ...old.palette, primary: augmentColor(seeds.primary), secondary: augmentColor(seeds.secondary) } },
  };
};

const laid = (over: string, page: string): string => {
  if (over === 'transparent') return page;
  const [r = 0, g = 0, b = 0, alpha = 1] = decomposeColor(over).values;
  return blend(page, `rgb(${r}, ${g}, ${b})`, alpha);
};

/** On the page and on the paper: each label at `min`, or else no lower than it read before. */
export const notLower = (theme: UiTheme, now: Read[], before: Read[], min: number, name: string): void => {
  expect(now).toHaveLength(before.length);
  const { default: page, paper } = theme.palette.background;
  now.forEach((read, i) => {
    for (const ground of [page, paper]) {
      const was = before[i] as Read;
      const floor = Math.min(min, exactSeen(was.ink, laid(was.over, ground)));
      expect(exactSeen(read.ink, laid(read.over, ground)), `${name}, read ${i} on ${ground}`).toBeGreaterThanOrEqual(floor - 0.02);
    }
  });
};
