import { alpha, darken, lighten } from './color';
import { resolveContrast, type UiContrast, type UiContrastOptions } from './contrast.core';
import { holdsAt, isTranslucent, pageGrounds, paintedOver, rgbaValues, worstRatio, type Absolutes } from './hold-contrast';
import { ABSOLUTE_INK } from './ink.core';
import { DARK_TEXT_PRIMARY, LIGHT_TEXT_PRIMARY } from './ink-over';
import { neutralRole, opaqueRole } from './palette-role';
import type { UiPalette, UiPaletteColor, UiPaletteKey } from './theme';

/**
 * ONE FUNCTION PICKS A READABLE INK FROM THE THEME (FUT-8225).
 *
 * `inkFor` answers "what colour do I write in here", `paintFill` "what do I
 * write on this fill". Both take the theme and never a ratio: the ratio is the
 * one the theme declares. Neither moves a fill; only the theme does that. No
 * renderer is behind this file, so the web, native and a host's own core read it.
 */

type Shared = Pick<UiPalette, 'mode' | 'text' | 'background' | 'primary' | 'secondary' | 'success' | 'warning' | 'info'>;
/** A `UiTheme`, or as much of one as this reads. Its `contrast` cannot be left out. */
type NeutralInkTheme = { palette: Shared & Pick<UiPalette, 'danger' | 'neutral'>; contrast: UiContrast };
/** A MUI `Theme`. MUI's own `contrastThreshold` tells it from a written-out object that forgot its `contrast`. */
type MuiInkTheme = {
  palette: Shared & { error: UiPaletteColor; common: Absolutes; contrastThreshold: number; grey: Partial<Record<400 | 600 | 800, string>> };
  contrast?: UiContrastOptions;
};
export type InkTheme = NeutralInkTheme | MuiInkTheme;

/** What the ink is for: body text, text WCAG calls large, or an icon, a border, a mark. */
export type InkUse = keyof UiContrast;

/** One painted layer: a colour, or the stops of a gradient (the ink then reads on every stop). */
export type InkLayer = string | readonly string[];

/** A palette role, the muted text, or a colour of the component's own. */
export type InkWish = UiPaletteKey | 'text.secondary' | (string & {});

export interface InkRequest {
  ink: InkWish;
  /** The layers as painted, the lowest first, over the page. Left out: the page and the paper. */
  on?: readonly InkLayer[];
  /** Defaults to `text`. */
  as?: InkUse;
}

export interface FillRequest<Fill extends InkLayer> {
  /** A palette role, a colour, or the stops of a gradient. */
  fill: Fill;
  /** The ink the fill would like. Left out: the role's own `contrastText`, or the theme's body text. */
  ink?: InkWish;
  /** What a see-through fill is painted over, the lowest first. Left out: the page and the paper. */
  on?: readonly InkLayer[];
  as?: InkUse;
}

const ROLES: readonly string[] = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'] satisfies UiPaletteKey[];
const isRole = (name: InkLayer): name is UiPaletteKey => typeof name === 'string' && ROLES.includes(name);

const roleOf = (theme: InkTheme, key: UiPaletteKey): UiPaletteColor => {
  if ('danger' in theme.palette) return theme.palette[key];
  if (key === 'neutral') return neutralRole(theme.palette.grey, resolveContrast(theme.contrast).text, theme.palette.background);
  return theme.palette[key === 'danger' ? 'error' : key];
};

const reported = new Set<string>();

/** Written out as `process.env.NODE_ENV`, which a bundler replaces: a browser has no `process` to ask. */
const isDevelopment = (): boolean => {
  try {
    return process.env.NODE_ENV !== 'production';
  } catch {
    return false;
  }
};

/** Says once, in development, that no ratio can be read from `color`. */
function report(color: string): void {
  if (reported.has(color) || !isDevelopment()) return;
  reported.add(color);
  // eslint-disable-next-line no-console -- a dev warning about the colour given has no other channel.
  console.warn(`@12-apps/ui: no contrast can be read from the colour "${color}". Use #nnn, #nnnnnn, rgb(), rgba(), hsl() or hsla().`);
}

/** Whether a ratio can be read from `color`. `var(--x)` and `currentColor` have none, and are reported. */
const isReadable = (color: string): boolean => {
  try {
    const values = rgbaValues(color);
    if (values.length >= 3 && values.every(Number.isFinite)) return true;
  } catch {
    // Reported below, with the colours that parse to no number.
  }
  report(color);
  return false;
};

/** Every colour the ink can sit on once `on` is painted over the page and the paper. A colour that cannot be read is left out. */
const groundsUnder = (theme: InkTheme, on: readonly InkLayer[] = []): string[] => {
  const plain = pageGrounds(theme).filter(isReadable);
  const page = plain.length > 0 ? plain : [theme.palette.mode === 'dark' ? ABSOLUTE_INK.black : ABSOLUTE_INK.white];
  const painted = on.reduce<string[]>((grounds, layer) => {
    const colours = (typeof layer === 'string' ? [layer] : layer).filter(isReadable);
    return colours.length > 0 ? paintedOver(colours, grounds) : grounds;
  }, page);
  return [...new Set(painted)];
};

const STEP = 0.04;
/** The 25th step of 4% is the absolute itself. */
const SHADES = 24;

/** The first of `ink`'s own shades that `holds`: a see-through ink gains opacity first, then it steps lighter or darker. */
const nearestShade = (ink: string, holds: (color: string) => boolean, lightFirst: boolean): string | undefined => {
  if (holds(ink)) return ink;
  const opacity = rgbaValues(ink)[3] ?? 1;
  for (let step = 1; opacity + step / 100 <= 1; step += 1) {
    const denser = alpha(ink, Math.round(opacity * 100 + step) / 100);
    if (holds(denser)) return denser;
  }
  const solid = isTranslucent(ink) ? alpha(ink, 1) : ink;
  const directions = lightFirst ? [lighten, darken] : [darken, lighten];
  for (let step = 1; step <= SHADES; step += 1) {
    const held = directions.map((shift) => shift(solid, step * STEP)).find(holds);
    if (held) return held;
  }
  return undefined;
};

/** `wish` on `grounds`: as it is, else its nearest shade that reads, else black or white. */
const inkOnGrounds = (theme: InkTheme, wish: string, grounds: readonly string[], as: InkUse): string => {
  const min = resolveContrast(theme.contrast)[as];
  const { white, black }: Absolutes = 'common' in theme.palette ? theme.palette.common : ABSOLUTE_INK;
  const lightFirst = worstRatio(white, grounds, min) > worstRatio(black, grounds, min);
  const holds = (color: string): boolean => worstRatio(color, grounds, min) >= min;
  return (isReadable(wish) ? nearestShade(wish, holds, lightFirst) : undefined) ?? (lightFirst ? white : black);
};

const wishOf = (theme: InkTheme, ink: InkWish): string => {
  if (ink === 'text.secondary') return theme.palette.text.secondary;
  return isRole(ink) ? roleOf(theme, ink).main : ink;
};

/**
 * The ink to write `ink` in, on `on`, at the contrast `theme` declares.
 *
 * It is `ink` itself where that reads, else the nearest shade of the same
 * colour that does, else black or white. A colour no ratio can be read from
 * (`var(--x)`) is reported in development and answered with black or white.
 *
 * @example inkFor(theme, { ink: 'danger' }) // the role as a word on the page
 * @example inkFor(theme, { ink: 'text.secondary', on: [theme.palette.background.paper, wash] })
 */
export const inkFor = (theme: InkTheme, { ink, on, as = 'text' }: InkRequest): string =>
  inkOnGrounds(theme, wishOf(theme, ink), groundsUnder(theme, on), as);

/** The ink a fill gets when its caller names none: `own` where it reads, else white, else the soft black, else full black. */
const inkOfFill = (theme: InkTheme, own: string, grounds: readonly string[], as: InkUse): string => {
  const min = resolveContrast(theme.contrast)[as];
  const reads = (ink: string): boolean => grounds.every((ground) => holdsAt(ground, ink, min));
  const held = [own, LIGHT_TEXT_PRIMARY, DARK_TEXT_PRIMARY].find((ink) => isReadable(ink) && reads(ink));
  return held ?? inkOnGrounds(theme, ABSOLUTE_INK.black, grounds, as);
};

/**
 * A fill and the ink written on it, together, so an opaque surface always
 * states its own ink. Paint `fill`, and write everything on it in `ink`.
 *
 * The fill comes back as given; a role comes back as its `main`, a see-through
 * one as the colour it shows on the paper.
 *
 * @example const { fill, ink } = paintFill(theme, { fill: 'success' })
 * @example const { fill, ink } = paintFill(theme, { fill: [role.main, role.dark] }) // a gradient
 */
export function paintFill<const Fill extends InkLayer>(theme: InkTheme, request: FillRequest<Fill>): { fill: Fill extends string ? string : Fill; ink: string };
export function paintFill(theme: InkTheme, { fill: asked, ink, on = [], as = 'text' }: FillRequest<InkLayer>): { fill: InkLayer; ink: string } {
  const role = isRole(asked) ? opaqueRole(theme, roleOf(theme, asked)) : undefined;
  const fill = role?.main ?? asked;
  const grounds = groundsUnder(theme, [...on, fill]);
  if (ink !== undefined) return { fill, ink: inkOnGrounds(theme, wishOf(theme, ink), grounds, as) };
  return { fill, ink: inkOfFill(theme, role?.contrastText ?? theme.palette.text.primary, grounds, as) };
}

/** `palette` with every role's `ink` filled in and its `text.secondary` held, at `contrast`: the theme's own use of {@link inkFor}. */
export function withInks(palette: UiPalette, contrast: UiContrast): UiPalette {
  const theme = { palette, contrast };
  const inked = (key: UiPaletteKey): UiPaletteColor => ({ ...palette[key], ink: inkFor(theme, { ink: key }) });
  return {
    ...palette,
    primary: inked('primary'),
    secondary: inked('secondary'),
    success: inked('success'),
    warning: inked('warning'),
    info: inked('info'),
    danger: inked('danger'),
    neutral: inked('neutral'),
    text: { ...palette.text, secondary: inkFor(theme, { ink: 'text.secondary' }) },
  };
}
