/**
 * THE CHECKED TRACK ON A BOX THAT A ROLE FILLS (FUT-8028), the same for the web and the native build: a track is a
 * solid, so it stands out of the Box no less than its colour as typed (a danger one on a danger Box fell 1.11 -> 1.03).
 */
import { describe, expect, it } from 'vitest';

import { exactSeen } from '../../../../tokens/__tests__/measure';
import { tintOf } from '../../../../tokens/declared-role';
import { worstRatio } from '../../../../tokens/hold-contrast';
import type { HeldStops } from '../../../../tokens/pair';
import { createUiTheme, type UiTheme, type UiThemeOptions } from '../../../../tokens/theme';

export const SWITCH_ROLES = ['primary', 'secondary', 'success', 'warning', 'info', 'danger'] as const;
export type SwitchRole = (typeof SWITCH_ROLES)[number];

const THEMES: Record<string, UiThemeOptions> = {
  light: {},
  dark: { mode: 'dark' },
  'light at 7': { contrast: { text: 7 } },
  'dark at 7': { mode: 'dark', contrast: { text: 7 } },
  'a pale brand': { palette: { primary: '#A7F3D0' } },
};
/** What 8 bits a channel can lose of a ratio. */
const ROUNDED = 0.02;

/** `paint` draws the checked track of a role on the page, or on a Box filled with `fill`. */
export function describeCheckedOnABox(name: string, paint: (theme: UiTheme, role: SwitchRole, fill?: string) => HeldStops): void {
  describe.each(Object.entries(THEMES))(`the checked track (${name}), %s`, (_theme, options) => {
    const theme = createUiTheme(options);
    const { text, nonText } = theme.contrast;
    const boxes = [...SWITCH_ROLES.map((role) => tintOf(theme.palette[role])), theme.palette.text.primary];

    it.each(SWITCH_ROLES)('%s stands out of every filled Box no less than as typed, and its ink reads', (role) => {
      const low = boxes.flatMap((box) => {
        const { fills, ink } = paint(theme, role, box);
        const track = fills[0] ?? '';
        const before = Math.min(nonText, worstRatio(tintOf(theme.palette[role]), [box], nonText));
        const after = worstRatio(track, [box], nonText);
        const seen = exactSeen(ink, track);
        return after < before - ROUNDED || seen < text - ROUNDED ? [`on ${box}: ${before.toFixed(2)} -> ${after.toFixed(2)}, ink ${seen.toFixed(2)}`] : [];
      });
      expect(low).toEqual([]);
    });

    it.each(SWITCH_ROLES)('%s keeps the colour of the page on the page', (role) => {
      expect(paint(theme, role).fills).toEqual([theme.palette[role].main]);
    });
  });
}
