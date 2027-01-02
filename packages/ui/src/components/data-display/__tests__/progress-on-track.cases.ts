/** How far a dial or a timed bar got shows beside the track it is drawn on and beside what lies around it (FUT-8236). */
import { describe, expect, it } from 'vitest';

import type { BoxBaseProps } from '../../layout/Box/Box.base';
import { expectRead } from '../../layout/__tests__/pointed-parts-contrast.cases';
import { solveBrandPalette } from '../../../tokens/brand-palette';
import { paintedOver } from '../../../tokens/hold-contrast';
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

const LOOKS = {
  'a dial': { variant: 'circular', value: 70 },
  'a dial that waits': { variant: 'circular' },
  'a running bar': { fillMs: 4000 },
  'a paused bar': { fillMs: 4000, paused: true },
  'a running gradient': { fillMs: 4000, variant: 'gradient' },
  'a running glass bar': { fillMs: 4000, variant: 'glass' },
} satisfies Record<string, ProgressBaseProps>;

/** What was drawn: every colour the fill has, the track it lies on, and what the `Box` around painted. */
export interface Drawn {
  fills: string[];
  track?: string;
  around: string;
}

/** Draws a progress with `props` in a `Box` with the props of `around`, and reads it. */
type Draw = (theme: UiTheme, around: object, props: ProgressBaseProps) => Drawn;

const CASES = Object.entries(LOOKS).flatMap(([look, props]) => Object.entries(AROUND).map(([place, around]) => [look, place, props, around] as const));

export function progressOnTrackCases(renderer: string, draw: Draw): void {
  describe.each(THEMES)(`how far a progress got, ${renderer}, %s`, (_name, theme) => {
    it.each(CASES)('shows on %s in %s, whatever its track', (_look, _place, props, around) => {
      const { background } = theme.palette;
      for (const track of TRACKS) {
        for (const color of COLOURS) {
          const drawn = draw(theme, around, { ...props, color, track });
          const under = paintedOver([drawn.around], [background.default, background.paper]);
          const on = [...under, ...(drawn.track ? paintedOver([drawn.track], under) : [])];
          expect(drawn.fills.length).toBeGreaterThan(0);
          for (const fill of drawn.fills) expectRead(theme, 'nonText', fill, on);
        }
      }
    });
  });
}

