/** How far a dial or a timed bar got shows beside the track it is drawn on and beside what lies around it (FUT-8236). */
import { describe, expect, it } from 'vitest';

import type { BoxBaseProps } from '../../layout/Box/Box.base';
import { expectRead } from '../../layout/__tests__/pointed-parts-contrast.cases';
import { solveBrandPalette } from '../../../tokens/brand-palette';
import { alpha, isReadable } from '../../../tokens/color';
import { resolveContrast } from '../../../tokens/contrast.core';
import { paintedOver, rgbaValues, worstRatio } from '../../../tokens/hold-contrast';
import { createUiTheme, type UiTheme } from '../../../tokens/theme';
import type { ProgressBaseProps } from '../Progress/Progress.base';

const LEVELS = [{ text: 4.5, nonText: 3 }, { text: 7, nonText: 4.5 }];

export const THEMES = (['light', 'dark'] as const).flatMap((mode) =>
  LEVELS.flatMap((contrast) => [
    [`stock ${mode} at ${contrast.text}`, createUiTheme({ mode, contrast })] as const,
    [`solved ${mode} at ${contrast.text}`, createUiTheme({ mode, contrast, brandPalette: solveBrandPalette({ mode, primary: '#C2410C', secondary: '#0E7490', contrast }) })] as const,
    [`typed ${mode} at ${contrast.text}`, createUiTheme({ mode, contrast, palette: { primary: '#ffd54f' } })] as const,
  ]),
);

export const AROUND = {
  'the page': {},
  'a tint': { tint: { color: 'primary', alpha: 0.12 } },
  'a primary Box': { bg: 'primary' },
  'a danger Box': { bg: 'danger', bgStep: 'solid' },
} satisfies Record<string, Partial<BoxBaseProps>>;

const TRACKS = [undefined, true, 'neutral', 'danger', 'primary'] as const;
const COLOURS = ['primary', 'warning', 'neutral'] as const;

/** The looks that mix their colours with what lies under them: they keep the role as the theme states it. */
const MIXED = {
  'a running gradient': { fillMs: 4000, variant: 'gradient' },
  'a running glass bar': { fillMs: 4000, variant: 'glass' },
} satisfies Record<string, ProgressBaseProps>;

const LOOKS = {
  'a dial': { variant: 'circular', value: 70 },
  'a dial that waits': { variant: 'circular' },
  'a running bar': { fillMs: 4000 },
  'a paused bar': { fillMs: 4000, paused: true },
  'a paused glass bar': { fillMs: 4000, paused: true, variant: 'glass' },
} satisfies Record<string, ProgressBaseProps>;

const ABSOLUTES = ['#ffffff', '#000000'];

type Colour = (typeof COLOURS)[number];

/** The two colours a role is painted in before anything is calculated, as the renderer reads them off the theme. */
type RoleOf = (theme: UiTheme, color: Colour) => { main: string; dark: string };

/** What a look is painted in where nothing is calculated: the role as the theme states it, or the muted ink of a bar that is held. */
const ownOf = (theme: UiTheme, role: ReturnType<RoleOf>, { paused, variant }: ProgressBaseProps, index: number): string => {
  if (paused) return theme.palette.text.secondary;
  if (variant === 'gradient' && index > 0) return role.dark;
  return variant === 'glass' ? alpha(role.main, 0.8) : role.main;
};

/** `fill` shows on each of `on`; where no ink shows on all of them, it shows on none less than the colour it is `own`, or at the number. */
const expectShown = (theme: UiTheme, fill: string, own: string, on: string[]): void => {
  const { nonText } = resolveContrast(theme.contrast);
  if (ABSOLUTES.some((ink) => worstRatio(ink, on, nonText) >= nonText)) return expectRead(theme, 'nonText', fill, on);
  for (const ground of on) {
    expect(worstRatio(fill, [ground], nonText), `${fill} on ${ground}`).toBeGreaterThanOrEqual(Math.min(nonText, worstRatio(own, [ground], nonText)) - 0.01);
  }
};

/** What was drawn: every colour the fill has, the track it lies on, and what the `Box` around painted. */
export interface Drawn {
  fills: readonly string[];
  track?: string;
  around: string;
}

/** Draws a progress with `props` in a `Box` with the props of `around`, and reads it. */
type Draw = (theme: UiTheme, around: object, props: ProgressBaseProps) => Drawn;

const casesOf = (looks: Record<string, ProgressBaseProps>) =>
  Object.entries(looks).flatMap(([look, props]) => Object.entries(AROUND).map(([place, around]) => [look, place, props, around] as const));

export function progressOnTrackCases(renderer: string, roleOf: RoleOf, draw: Draw): void {
  describe.each(THEMES)(`how far a progress got, ${renderer}, %s`, (_name, theme) => {
    it.each(casesOf(LOOKS))('shows on %s in %s, whatever its track', (_look, _place, props, around) => {
      const { background } = theme.palette;
      for (const track of TRACKS) {
        for (const color of COLOURS) {
          const drawn = draw(theme, around, { ...props, color, track });
          const under = paintedOver([drawn.around], [background.default, background.paper]);
          const on = [...under, ...(drawn.track ? paintedOver([drawn.track], under) : [])];
          expect(drawn.fills.length).toBeGreaterThan(0);
          expect(drawn.fills.filter((fill) => !isReadable(fill))).toEqual([]);
          drawn.fills.forEach((fill, index) => expectShown(theme, fill, ownOf(theme, roleOf(theme, color), props, index), on));
        }
      }
    });

    it.each(casesOf(MIXED))('leaves %s in %s in the colours of its role', (_look, _place, props, around) => {
      for (const color of COLOURS) {
        const { fills } = draw(theme, around, { ...props, color, track: 'danger' });
        expect(fills.length).toBeGreaterThan(0);
        fills.forEach((fill, index) => expect(rgbaValues(fill)).toEqual(rgbaValues(ownOf(theme, roleOf(theme, color), props, index))));
      }
    });
  });
}

