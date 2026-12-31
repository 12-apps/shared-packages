/**
 * Every ink of a `Label` reads on the ground the label paints (FUT-8240), on both renderers: over the page and over the
 * fill of a `Box`, at rest, under the pointer and at every point of the pulse. None reads both under the theme's number
 * and under the colour the theme typed for it.
 */
import { createTheme, type Theme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { LABEL_PULSE } from './Label.metrics';
import { type LabelStyleFlags, labelStyles, markColor } from './Label.styles';
import { type LabelLook, labelBoxStyle, labelMarkInk, labelTextStyle } from './Label.styles.native';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { solveBrandPalette } from '../../../tokens/brand-palette';
import { alpha } from '../../../tokens/color';
import { paintedOver } from '../../../tokens/hold-contrast';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { createUiTheme, type UiTheme } from '../../../tokens/theme';
import { wordHere } from '../../../tokens/words-on-fill';
import { wordsAsTyped } from '../../layout/Box/box-colors';

const VARIANTS = ['default', 'filled', 'outlined', 'glass', 'gradient', 'minimal'] as const;
const COLOURS = ['neutral', 'primary', 'success', 'warning', 'danger'] as const;
/** The parts of a label in each of its colours. */
const everyColour = (parts: (color: (typeof COLOURS)[number]) => Seen[]): Seen[] => COLOURS.flatMap(parts);
const LOOK: LabelLook = { variant: 'default', size: 'md', color: 'neutral', weight: 'regular', transform: 'none', align: 'left', error: false, disabled: false, glow: false, pulse: false };
const FLAGS: LabelStyleFlags = { ...LOOK, ripple: false, srOnly: false, nowrap: false, truncate: false, clickable: true };
/** Main's faintest point of the beat, which every reading here is set against. */
const FAINTEST_BEFORE = 0.6;

const PAGES: [string, UiTheme][] = (['light', 'dark'] as const).flatMap((mode): [string, UiTheme][] => [
  [`${mode}, solved`, createUiTheme({ mode, brandPalette: solveBrandPalette({ primary: '#6366f1', mode, contrast: { text: 4.5 } }) })],
  [`${mode}, solved from a dark blue`, createUiTheme({ mode, brandPalette: solveBrandPalette({ primary: '#1B263B', mode, contrast: { text: 4.5 } }) })],
  [`${mode}, typed`, createUiTheme({ mode, palette: { primary: '#2F8F83' } })],
]);

/** Where a label stands: the theme it reads there, for either renderer, and the colour around it. */
interface Place {
  mui: Theme;
  theme: UiTheme;
  bare: string;
}

interface Seen {
  ink: string;
  typed: string;
  /** What the label paints there, if anything. */
  tint?: string;
}

const paintedOn = (tint: string | undefined, bare: string): string => (tint ? paintedOver([tint], [bare])[0] ?? bare : bare);
const fadedOver = (colour: string, bare: string, share: number): string => paintedOver([alpha(colour, share)], [bare])[0] ?? colour;

/** `ink` on `tint` over `bare`, the whole label faded to `opacity`. */
const reading = (ink: string, tint: string | undefined, bare: string, opacity = 1): number => {
  const ground = paintedOn(tint, bare);
  const word = paintedOver([ink], [ground])[0] ?? ink;
  return exactSeen(fadedOver(word, bare, opacity), fadedOver(ground, bare, opacity));
};

const keeps = ({ ink, typed, tint }: Seen, bare: string, where: string): void =>
  expect(reading(ink, tint, bare), `${where}: ${ink} on ${tint ?? 'nothing'} over ${bare}`).toBeGreaterThanOrEqual(Math.min(4.5, reading(typed, tint, bare)) - 0.01);

const roleIn = (theme: UiTheme, color: (typeof COLOURS)[number]) => (color === 'neutral' ? undefined : theme.palette[color]);

/** The words and the mark of a web label, at rest and under the pointer. */
const webParts = ({ mui, theme }: Place, variant: (typeof VARIANTS)[number], color: (typeof COLOURS)[number], pulse = false): Seen[] => {
  const flags = { ...FLAGS, variant, color, pulse };
  const rest = labelStyles(mui, flags) as Record<string, string> & { '&:hover': Record<string, string> };
  const role = roleIn(theme, color);
  if (variant === 'gradient') {
    const stops = String(rest.background).match(/#[0-9a-f]{6}|rgba?\([^)]*\)/gi) ?? [];
    const { light, main } = role ?? theme.palette.primary;
    return [{ ink: stops[0] ?? '', typed: light }, { ink: stops.at(-1) ?? '', typed: main }];
  }
  const typed = role?.main ?? wordHere(mui, 'primary');
  const hover = { ...rest, ...rest['&:hover'] };
  const mark = variant === 'filled' ? [] : [{ ink: markColor(mui, flags), typed: theme.palette.danger.main }];
  return [
    { ink: String(rest.color), typed, tint: rest.backgroundColor },
    { ink: String(hover.color), typed: variant === 'minimal' ? theme.palette.primary.main : typed, tint: hover.backgroundColor },
    ...mark.flatMap((seen) => [{ ...seen, tint: rest.backgroundColor }, { ...seen, tint: hover.backgroundColor }]),
  ];
};

const nativeParts = ({ theme }: Place, variant: (typeof VARIANTS)[number], color: (typeof COLOURS)[number], pulse = false): Seen[] => {
  const look = { ...LOOK, variant, color, pulse };
  const role = roleIn(theme, color);
  const tint = labelBoxStyle(theme, look).backgroundColor as string | undefined;
  const ink = labelTextStyle(theme, look).color;
  const typed = role?.main ?? wordHere(theme, 'primary');
  if (variant === 'gradient') return [{ ink, typed: (role ?? theme.palette.primary).light }];
  const mark = { ink: labelMarkInk(theme, look), typed: variant === 'filled' ? typed : theme.palette.danger.main, tint };
  return [{ ink, typed, tint }, mark];
};

/** What a gradient label draws in each of its colours, on both renderers. */
const gradientParts = (place: Place): Seen[] =>
  COLOURS.flatMap((color) => [...webParts(place, 'gradient', color, true), ...nativeParts(place, 'gradient', color, true)]);

describe.each(PAGES)('a label, %s', (_name, page) => {
  const { paper, default: ground } = page.palette.background;
  const fills = [page.palette.primary.main, page.palette.success.main, page.palette.text.primary].map((fill) => paintedOn(fill, paper));
  const mui = createTheme(muiThemeOptionsFrom(page));
  const onPage = [paper, ground].map((bare): Place => ({ mui, theme: page, bare }));
  const places = [...onPage, ...fills.map((bare): Place => ({ mui: wordsAsTyped(mui, bare), theme: wordsAsTyped(page, bare), bare }))];

  it.each(VARIANTS)('reads on what the %s one paints, at rest and under the pointer', (variant) => {
    for (const place of places) {
      for (const color of COLOURS) {
        for (const seen of webParts(place, variant, color)) keeps(seen, place.bare, `web ${color}`);
        for (const seen of nativeParts(place, variant, color)) keeps(seen, place.bare, `native ${color}`);
      }
    }
  });

  it.each(VARIANTS)('reads over the whole beat of a pulsing %s one', (variant) => {
    for (const place of places) {
      for (const seen of everyColour((color) => [...webParts(place, variant, color, true), ...nativeParts(place, variant, color, true)])) {
        for (const at of [0, 0.25, 0.5, 0.75, 1]) {
          const now = reading(seen.ink, seen.tint, place.bare, 1 - at * (1 - LABEL_PULSE.lowOpacity));
          const before = reading(seen.typed, seen.tint, place.bare, 1 - at * (1 - FAINTEST_BEFORE));
          expect(now, `${seen.ink} at ${at} of the fade over ${place.bare}`).toBeGreaterThanOrEqual(Math.min(4.5, before) - 0.01);
        }
      }
    }
  });

  it('holds every point of the beat of a gradient label at the number, on the page', () => {
    for (const place of onPage) {
      for (const { ink } of gradientParts(place)) {
        expect(reading(ink, undefined, place.bare, LABEL_PULSE.lowOpacity)).toBeGreaterThanOrEqual(4.49);
      }
    }
  });
});
