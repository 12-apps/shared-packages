/**
 * EVERY NATIVE FILL THAT PAINTED `dark` UNDER `contrastText` PAINTS `hover`
 * (FUT-8028), as `hover-painters.test.tsx` reads it on the web: the one a host
 * states, or the computed one where the theme carries none.
 */
import { describe, expect, it } from 'vitest';

import { chipPaint } from '../../components/data-display/Chip/Chip.look.native';
import { buttonPalette } from '../../components/form/Button/Button.metrics';
import { paintFor } from '../../components/form/Button/Button.native';
import { tabsPaint } from '../../components/navigation/Tabs/Tabs.paint.native';
import { pageGrounds } from '../hold-contrast';
import { hoverFill } from '../hover-fill';
import { hoverFill as published } from '../index.native';
import { createUiTheme, type UiPaletteColor, type UiTheme } from '../theme';
import { exactSeen } from './measure';

const INK = 'rgba(0, 0, 0, 0.87)';
const ROLE: UiPaletteColor = { main: '#0e9f6e', light: '#3eb28b', dark: '#0a6f4d', contrastText: INK };
const GROUNDS = pageGrounds(createUiTheme());
const STATED = '#13c489';

const themed = (hover: string | undefined, text?: number): UiTheme => {
  const theme = createUiTheme({ contrast: { text } });
  return { ...theme, palette: { ...theme.palette, primary: { ...ROLE, hover } } };
};

const PAINTERS: Array<[string, (theme: UiTheme) => unknown]> = [
  ['a pressed solid Button', (theme) => paintFor(theme, 'solid', 'primary', buttonPalette(theme, 'primary'), false).pressed.backgroundColor],
  ['a pressed filled Chip', (theme) => chipPaint(theme, 'filled', 'primary', false).pressed?.backgroundColor],
  [
    'a pressed Tabs pill',
    (theme) => {
      const paint = tabsPaint(theme, { variant: 'pills', size: 'md', compact: false, fullWidth: false, vertical: false, dividers: false } as never);
      return (paint.tab({ selected: true, pressed: true } as never) as { backgroundColor: string }).backgroundColor;
    },
  ],
];

it('publishes `hoverFill` for a host that paints its own', () => expect(published).toBe(hoverFill));

describe.each(PAINTERS)('%s', (_name, paint) => {
  it('paints the `hover` the host states', () => expect(paint(themed(STATED))).toBe(STATED));

  it('paints a computed one, never `dark` and never undefined, where the theme carries none', () => {
    expect(paint(themed(undefined))).toBe(hoverFill(ROLE, 4.5, GROUNDS));
    expect(paint(themed(undefined))).not.toBe(ROLE.dark);
  });

  it('computes it at the ratio the theme declares', () => {
    // The rest pair may change its ink to hold 7; `on-fill.native.test.tsx` reads the ink that is drawn.
    const fill = String(paint(themed(undefined, 7)));
    expect(Math.max(...[INK, '#000', '#fff'].map((ink) => exactSeen(ink, fill)))).toBeGreaterThanOrEqual(7);
    expect(fill).not.toBe(hoverFill(ROLE, 4.5, GROUNDS));
  });
});
