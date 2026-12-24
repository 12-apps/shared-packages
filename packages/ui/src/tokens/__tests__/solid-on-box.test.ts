/**
 * A SOLID FILL ON A BOX THAT ANOTHER ROLE FILLS (FUT-8028): the page's calculated pair knows nothing of the Box, so an
 * info button with a dark ink hovered lighter, into an orange Box (2.38 as typed, 1.38 calculated), and a secondary one
 * stood at 1.02 on a primary Box where the typed one stands at 1.05.
 */
import { describe, expect, it } from 'vitest';

import { tintOf, tintStep } from '../declared-role';
import { worstRatio } from '../hold-contrast';
import { solidRole } from '../palette-role';
import { groundTheme } from '../surface-theme';
import { createUiTheme, type UiTheme, type UiThemeOptions } from '../theme';

import { exactSeen } from './measure';

const ROLES = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;
const THEMES: [string, UiThemeOptions][] = [
  ['light', {}],
  ['dark', { mode: 'dark' }],
  ['green', { palette: { primary: '#00A859' } }],
  ['green dark', { mode: 'dark', palette: { primary: '#00A859' } }],
  ['pale', { palette: { primary: '#A7F3D0' } }],
  ['light at 3', { contrast: { text: 3 } }],
  ['light at 7', { contrast: { text: 7 } }],
  ['dark at 7', { mode: 'dark', contrast: { text: 7 } }],
];
/** What 8 bits a channel can lose of a ratio. */
const ROUNDED = 0.02;

const boxes = (theme: UiTheme): [string, string][] => [
  ...ROLES.map((role): [string, string] => [role, tintOf(theme.palette[role])]),
  ['inverse', theme.palette.text.primary],
];

describe.each(THEMES)('a solid on a filled Box, %s', (_name, options) => {
  const theme = createUiTheme(options);
  const { text, nonText } = theme.contrast;

  it.each(boxes(theme))('on %s: no fill and no hover sinks under the typed one, and the ink reads on both', (_box, ground) => {
    const inside = groundTheme(theme, { fills: [ground] });
    const behind = inside.paintedOn?.grounds[0] ?? ground;
    for (const key of ROLES) {
      const role = theme.palette[key];
      const now = solidRole(inside, inside.palette[key]);
      const floor = (typed: string): number => Math.min(nonText, worstRatio(typed, [behind], nonText)) - ROUNDED;
      expect(worstRatio(now.main, [behind], nonText), `${key} at rest`).toBeGreaterThanOrEqual(floor(tintOf(role)));
      expect(worstRatio(now.hover, [behind], nonText), `${key} hovered`).toBeGreaterThanOrEqual(Math.max(floor(tintOf(role)), floor(tintStep(role, 'dark'))));
      for (const fill of [now.main, now.hover]) expect(exactSeen(now.contrastText, fill), `the ink on ${key}`).toBeGreaterThanOrEqual(text - ROUNDED);
      expect(now.hover, `${key} shows its hover`).not.toBe(now.main);
    }
  });

  it('on the page every role is painted as the page calculated it', () => {
    for (const key of ROLES) expect(solidRole(theme, theme.palette[key])).toBe(theme.palette[key]);
  });
});

it('keeps the pair of the page where the Box takes nothing from it', () => {
  const theme = createUiTheme();
  const inside = groundTheme(theme, { fills: ['#ffffff'] });
  for (const key of ROLES) expect(solidRole(inside, inside.palette[key])).toBe(inside.palette[key]);
});
