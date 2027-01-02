import { blend, darken, decomposeColor, getContrastRatio, getLuminance, lighten } from './color';
import { brandPaint, type FillRole, type FillTheme, isBrand } from './brand-fill';
import { resolveContrast } from './contrast.core';

/**
 * The two colours of a button drawn as a bar (`progress`): the TRACK (what is
 * still to go) and the FILL (what is done), both computed from the button's own
 * palette. A store's brand is the track as it was typed ({@link progressPaint}); what follows is how any other colour moves.
 *
 * The label sits on both, in the palette's `contrastText`, so BOTH must keep
 * the theme's number for text with it AS DRAWN (alpha-blended, `drawnInk`)
 * — for any palette, not just the default
 * one. A washed-out track (the button's colour at some alpha) cannot promise
 * that: `#1976d2` at 65 % over white gave 2.6:1. So the track is the button's
 * colour pushed AWAY from the ink until it reads, and the fill is the track
 * pushed further the same way, so the two stay apart and both stay readable.
 */
export const BUTTON_PROGRESS_MIN_CONTRAST = resolveContrast().text;

/** The least contrast between fill and track: the bar must show at a glance. */
export const BUTTON_PROGRESS_MIN_SEPARATION = 1.3;

/** How far the fill sits from the track: enough to see the bar at a glance. */
const FILL_SHIFT = 0.3;

const STEP = 0.05;

/**
 * The label as DRAWN on `surface`: `ink` at its own alpha, flattened over it.
 * MUI's dark `contrastText` is `rgba(0, 0, 0, 0.87)`; measuring the raw value
 * as if it were black over-states the contrast the eye actually gets.
 */
export function drawnInk(ink: string, surface: string): string {
  const { type, values } = decomposeColor(ink);
  const opacity = type === 'rgba' || type === 'hsla' ? (values[3] ?? 1) : 1;
  return blend(surface, ink, opacity);
}

/** How well the label, as drawn on `surface`, reads there. */
export function labelContrast(ink: string, surface: string): number {
  return getContrastRatio(drawnInk(ink, surface), surface);
}

/** `color` moved away from `ink` — darker under light ink, lighter under dark — or toward it. */
function shiftFromInk(color: string, ink: string, coefficient: number, toward = false): string {
  return (getLuminance(ink) > 0.5 === toward ? lighten : darken)(color, coefficient);
}

/** The nearest shade of `color`, away from `ink`, that keeps `minimum` contrast with it. */
export function withContrast(color: string, ink: string, minimum = BUTTON_PROGRESS_MIN_CONTRAST): string {
  for (let coefficient = 0; coefficient <= 1; coefficient += STEP) {
    const shade = shiftFromInk(color, ink, coefficient);
    if (labelContrast(ink, shade) >= minimum) return shade;
  }
  return shiftFromInk(color, ink, 1);
}

export interface ButtonProgressColors {
  track: string;
  fill: string;
}

/**
 * The shade of `color` CLOSEST to `ink` that still keeps `minimum` contrast with
 * it — for a colour already at the far end (black under white ink), the only
 * room left to put a second shade in.
 */
function lastReadableTowardInk(color: string, ink: string, minimum = BUTTON_PROGRESS_MIN_CONTRAST): string {
  for (let coefficient = 1; coefficient > 0; coefficient -= STEP / 2) {
    const shade = shiftFromInk(color, ink, coefficient, true);
    if (labelContrast(ink, shade) >= minimum) return shade;
  }
  return color;
}

/** `fill` pushed on from the ink, until it stands `seam` off its track. The label reads on it better at each step. */
function apart({ track, fill }: ButtonProgressColors, ink: string, seam: number): ButtonProgressColors {
  for (let coefficient = 0; coefficient < 1; coefficient += STEP) {
    const shade = shiftFromInk(fill, ink, coefficient);
    if (getContrastRatio(track, shade) >= seam) return { track, fill: shade };
  }
  return { track, fill: shiftFromInk(fill, ink, 1) };
}

/**
 * Track and fill. Normally the fill is the track pushed further from the ink.
 * A brand already at the far end (black, white, a pale yellow) has no room
 * there — the push lands on the same colour and the bar vanishes — so the
 * track moves TOWARD the ink instead, to the last shade that still reads, and
 * the far-end colour becomes the fill. Either way the label reads on both and
 * the two stay {@link BUTTON_PROGRESS_MIN_SEPARATION} apart.
 *
 * A stricter `minimum` takes the track from the ink, and the same push shows less there: the fill goes on until the two
 * stand as far apart as at the default number.
 */
export function buttonProgressColors(main: string, ink: string, minimum = BUTTON_PROGRESS_MIN_CONTRAST): ButtonProgressColors {
  const held = trackAndFill(main, ink, minimum);
  if (minimum <= BUTTON_PROGRESS_MIN_CONTRAST) return held;
  const plain = trackAndFill(main, ink, BUTTON_PROGRESS_MIN_CONTRAST);
  return apart(held, ink, getContrastRatio(plain.track, plain.fill));
}

function trackAndFill(main: string, ink: string, minimum: number): ButtonProgressColors {
  const readable = withContrast(main, ink, minimum);
  const pushed = shiftFromInk(readable, ink, FILL_SHIFT);
  if (getContrastRatio(readable, pushed) >= BUTTON_PROGRESS_MIN_SEPARATION) {
    return { track: readable, fill: pushed };
  }
  return { track: lastReadableTowardInk(readable, ink, minimum), fill: readable };
}

/** A bar as it is painted: its two colours, the label over both, and the track the default number leaves. */
export interface ProgressPaint extends ButtonProgressColors {
  ink: string;
  stood: string;
}

/** The done part over a track that stays as typed: a shade further from its `ink`, or, with no room there, the last one toward it that reads. */
const fillOver = (track: string, ink: string, minimum: number): string => {
  const pushed = shiftFromInk(track, ink, FILL_SHIFT);
  return getContrastRatio(track, pushed) >= BUTTON_PROGRESS_MIN_SEPARATION ? pushed : lastReadableTowardInk(track, ink, minimum);
};

/** The bar of a button in `color`: on a brand the solid beside it, its colour as typed under the ink calculated for it; on any other {@link buttonProgressColors}. */
export const progressPaint = (theme: FillTheme, color: string, role: FillRole): ProgressPaint => {
  const { text } = resolveContrast(theme.contrast);
  if (isBrand(color)) {
    const { fill: track, ink } = brandPaint(theme, role);
    return { track, ink, stood: track, fill: fillOver(track, ink, text) };
  }
  const { main, contrastText: ink } = role;
  return { ...buttonProgressColors(main, ink, text), ink, stood: buttonProgressColors(main, ink).track };
};
