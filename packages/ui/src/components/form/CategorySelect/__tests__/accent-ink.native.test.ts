/**
 * The native trigger, chip and tray heading keep the theme's text ratio on every
 * tint their words are read on, as the web's do (`accent-ink.test.ts`).
 */
import { describe, expect, it } from 'vitest';

import { blend } from '../../../../tokens/color';
import { tintOf } from '../../../../tokens/declared-role';
import { createUiTheme, type UiTheme } from '../../../../tokens/theme';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { countBadgeStyle } from '../../../feedback/SequenceResolver/SequenceResolver.look.native';
import { chipInk, chipStyle, trayLabelStyle, trayStyle } from '../CategoryPanel.look.native';
import { wash } from '../CategorySelect.look.native';
import { triggerInk, triggerStyle } from '../CategoryTrigger.look.native';

type Mode = 'light' | 'dark';

const themeOf = (mode: Mode, primary?: string, text?: number): UiTheme =>
  createUiTheme({ mode, ...(primary ? { palette: { primary } } : {}), ...(text ? { contrast: { text } } : {}) });

const painted = (theme: UiTheme, page: string, alphas: number[]): string =>
  alphas.reduce((ground, alpha) => blend(ground, tintOf(theme.palette.primary), alpha), page);

const lowest = (theme: UiTheme, ink: string, ...alphas: number[]): number =>
  Math.min(
    ...[theme.palette.background.default, theme.palette.background.paper].map((page) => exactSeen(ink, painted(theme, page, alphas))),
  );

const trayInk = (theme: UiTheme): string => String(trayLabelStyle(theme).color);

const AT_REST = { selected: true, open: false, disabled: false, fullWidth: false, size: undefined, pressed: false, focused: false, error: false };

describe('the ink on the native accent washes', () => {
  it.each([
    ['light', '#ff3ce1', undefined],
    ['dark', undefined, undefined],
    ['dark', '#f00000', undefined],
    ['light', '#0E9F6E', 7],
    ['dark', '#0E9F6E', 7],
    ['dark', undefined, 3],
  ] as const)('holds the declared ratio: %s, %s, %s', (mode, primary, text) => {
    const theme = themeOf(mode, primary, text);
    const min = theme.contrast.text;
    expect(lowest(theme, triggerInk(theme, true), 0.08), 'trigger').toBeGreaterThanOrEqual(min);
    expect(lowest(theme, chipInk(theme), 0.03, 0.08), 'chip in its tray').toBeGreaterThanOrEqual(min);
    expect(lowest(theme, chipInk(theme), 0.03, 0.08, 0.16), 'pressed button in its tray').toBeGreaterThanOrEqual(min);
    expect(lowest(theme, trayInk(theme), 0.03), 'tray heading').toBeGreaterThanOrEqual(min);
  });

  it('is what the palette step does not do: the dark step misses 4.5 in dark mode', () => {
    const theme = themeOf('dark');
    expect(lowest(theme, theme.palette.primary.dark, 0.08)).toBeLessThan(4.5);
  });

  it('returns an ink that already holds as it was given, and leaves an unselected trigger on the page text', () => {
    const theme = themeOf('light');
    expect(triggerInk(theme, true)).toBe(theme.palette.primary.dark);
    expect(triggerInk(theme, false)).toBe(theme.palette.text.primary);
  });

  it('paints its tints from the brand as typed, not from the calculated fill', () => {
    const theme = themeOf('light', '#A7F3D0');
    expect(theme.palette.primary.main).not.toBe(tintOf(theme.palette.primary));
    expect(triggerStyle(theme, AT_REST).backgroundColor).toBe(wash(theme, 0.08));
    expect(chipStyle(theme).backgroundColor).toBe(wash(theme, 0.08));
    expect(trayStyle(theme).backgroundColor).toBe(wash(theme, 0.03));
    expect(wash(theme, 0.08)).toBe('rgba(167, 243, 208, 0.08)');
  });

  it("paints the resolver's count on the typed signal too, as the web's softSignal", () => {
    const theme = createUiTheme({ mode: 'light', palette: { danger: '#FFB6C1' } });
    const { danger, background } = theme.palette;
    expect(danger.main).not.toBe(tintOf(danger));
    expect(countBadgeStyle(theme).box.backgroundColor).toBe(blend(background.paper, tintOf(danger), 0.08));
  });
});
