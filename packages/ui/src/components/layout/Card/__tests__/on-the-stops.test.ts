/** The web parts that ask for the grounds themselves, handed the theme a gradient Card hands down (FUT-8028). */
import { describe, expect, it } from 'vitest';

import { createTheme } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { themeOnGrounds } from '../../../../provider/PageTheme';
import { alpha } from '../../../../tokens/color';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { inkOn, pageGrounds } from '../../../../tokens/hold-contrast';
import { onGrounds } from '../../../../tokens/palette-role';
import { createUiTheme, type UiThemeOptions } from '../../../../tokens/theme';
import { inkOnPrimaryWash } from '../../../../tokens/wash-ink';
import { gradientLook } from '../../../data-display/Alert/Alert.gradient';
import { GRADIENT_MODEL } from '../../../data-display/Alert/Alert.metrics';
import { errorTextInk } from '../../../form/Form/Form.ink';
import { floatingLabelStyles } from '../../../form/Input/Input.styles';
import { barStyles } from '../../../form/Menubar/Menubar.styles';
import { checkedPaint } from '../../../form/Switch/Switch.styles';
import { getColorFromTheme, variantStyles } from '../../../form/Toggle/Toggle.styles';
import { cardGradient } from '../Card.gradient';

const THEMES: Record<string, UiThemeOptions> = {
  light: {},
  dark: { mode: 'dark' },
  'light at 7': { contrast: { text: 7 } },
  'dark at 7': { mode: 'dark', contrast: { text: 7 } },
  'a see-through brand': { palette: { primary: 'rgba(21, 101, 192, 0.4)' } },
  'a see-through brand, dark': { mode: 'dark', palette: { primary: 'rgba(21, 101, 192, 0.4)' } },
  'a pale brand': { palette: { primary: '#A7F3D0' } },
  'a green brand': { palette: { primary: '#00A859' } },
};
const BAR: Parameters<typeof barStyles>[1] = {
  variant: 'default', size: 'md', color: 'neutral', glow: false, pulse: false, glass: false, gradient: false, blur: false, transparent: false, elevation: 0,
};

describe.each(Object.entries(THEMES))('on a web gradient Card, %s', (_name, options) => {
  const ui = createUiTheme(options);
  const page = createTheme(muiThemeOptionsFrom(ui));
  const { grounds, typed } = cardGradient(ui, [ui.palette.primary, ui.palette.secondary], true);
  const theme = themeOnGrounds(page, grounds, typed);
  const { text, nonText } = ui.contrast;
  const holds = (ink: unknown, fill: string | undefined, least = text): void => {
    for (const ground of grounds) {
      const under = fill === undefined ? ground : inkOn(fill, ground);
      expect(exactSeen(String(ink), under), `${String(ink)} on ${under}`).toBeGreaterThanOrEqual(least - 0.001);
    }
  };

  it('a transparent bar, a form\'s error and an ink on a wash read on every stop', () => {
    holds(barStyles(theme, { ...BAR, transparent: true }).color, undefined);
    holds(errorTextInk(theme), undefined);
    holds(inkOnPrimaryWash(theme, page.palette.primary.main, [[0]]), undefined);
  });

  it('a glass bar reads under its words, where the bar and its toolbar both lay the paper', () => {
    for (const [glass, share] of [[false, 0.8], [true, 0.1]] as const) {
      const { color, backgroundColor } = barStyles(theme, { ...BAR, variant: 'glass', glass });
      const once = grounds.map((ground) => inkOn(String(backgroundColor), ground));
      const wash = alpha(theme.palette.background.paper, share);
      for (const under of once.map((ground) => inkOn(wash, ground))) {
        // At 7 a mid stop holds no ink at all: the absolute is then the furthest there is.
        const furthest = Math.max(exactSeen('#000', under), exactSeen('#fff', under));
        expect(exactSeen(String(color), under), `${String(color)} on ${under}`).toBeGreaterThanOrEqual(Math.min(text, furthest) - 0.02);
      }
    }
  });

  it('a disabled soft toggle reads as well as the typed one did on the stops as typed', () => {
    const wash = (of: typeof theme, disabled: boolean): string => {
      const look = variantStyles(of, 'soft', getColorFromTheme(of, 'primary'));
      return String(((disabled ? look['&.Mui-disabled'] : undefined) as { backgroundColor?: string } | undefined)?.backgroundColor ?? look.backgroundColor);
    };
    const held = onGrounds(theme);
    for (const [i, ground] of grounds.entries()) {
      const [now, then] = [inkOn(wash(held, true), ground), inkOn(wash(page, false), typed[i] ?? '')];
      expect(exactSeen(held.palette.action.disabled, now), `${held.palette.action.disabled} on ${now}`).toBeGreaterThanOrEqual(exactSeen(page.palette.action.disabled, then) - 0.02);
    }
  });

  it('a filled bar and a checked switch stand on every stop, under an ink that holds', () => {
    const bar = barStyles(theme, { ...BAR, color: 'primary' });
    const { ink, fills } = checkedPaint(theme, {}, page.palette.primary);
    for (const [on, fill] of [[bar.color, String(bar.backgroundColor)], [ink, fills[0] ?? '']] as const) {
      holds(on, fill);
      holds(fill, undefined, nonText);
    }
  });

  it('a gradient Alert reads, and stands on every stop or as far off them as its ink lets it', () => {
    const hue = page.palette.info;
    const { ink, from, to } = gradientLook(theme, hue);
    const fills = [from, to].map((end) => alpha(end, GRADIENT_MODEL.stopAlpha));
    for (const fill of fills) for (const ground of grounds) {
      const under = inkOn(fill, ground);
      expect(exactSeen(ink, under), `${ink} on ${under}`).toBeGreaterThanOrEqual(text - 0.001);
    }
    // Under dark ink on a pale stop no fill does both: white is then the furthest there is.
    const worst = (all: readonly string[]): number => Math.min(...all.flatMap((fill) => grounds.map((ground) => exactSeen(inkOn(fill, ground), ground))));
    const furthest = worst([alpha(ui.mode === 'dark' ? '#000' : '#fff', 0.9)]);
    expect(worst(fills), fills.join(' ')).toBeGreaterThanOrEqual(Math.min(nonText, furthest) - 0.02);
  });

  it('a bar of paper stays the page\'s', () => {
    const { backgroundColor, color } = barStyles(theme, BAR);
    expect([backgroundColor, color]).toEqual([page.palette.background.paper, page.palette.text.primary]);
  });

  // Read from the rule, not from a drawn label: jsdom takes the last sheet, whatever its specificity.
  it('a raised field label, on its own paper, writes in the page\'s inks', () => {
    const { text: inks, primary, error, warning, background } = page.palette;
    expect(floatingLabelStyles(theme)).toMatchObject({
      '& .MuiInputLabel-root': {
        '&.MuiInputLabel-shrink': {
          backgroundColor: background.paper,
          color: inks.secondary,
          '&.Mui-focused': { color: primary.main },
          '&.Mui-disabled': { color: inks.disabled },
          '&.Mui-error': { color: error.main },
        },
      },
    });
    const tone = { color: warning.main };
    expect(floatingLabelStyles(theme, true)).toMatchObject({ '& .MuiInputLabel-root': { '&.MuiInputLabel-shrink': { ...tone, '&.Mui-focused': tone } } });
  });
});

it.each(['light', 'dark'] as const)('a see-through brand\'s checked switch stands on the page too, %s', (mode) => {
  const page = createTheme(muiThemeOptionsFrom(createUiTheme({ mode, palette: { primary: 'rgba(21, 101, 192, 0.4)' } })));
  for (const flags of [{}, { gradient: true }]) for (const fill of checkedPaint(page, flags, page.palette.primary).fills) {
    for (const ground of pageGrounds(page)) expect(exactSeen(fill, ground), `${fill} on ${ground}`).toBeGreaterThanOrEqual(3);
  }
});
