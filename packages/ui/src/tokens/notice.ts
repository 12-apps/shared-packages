import { ABSOLUTE_INK } from './absolute-ink.core';
import { alpha, blend, darken, lighten, recomposeColor } from './color';
import { type ContrastLevel, resolveContrast } from './contrast.core';
import { paintedOver, rgbaValues } from './hold-contrast';
import { cardSurfaces, inkFor, type InkTheme } from './ink-for';
import { deriveGradient, gradientBasis, type GradientModel, sweepPoints } from './notice-gradient';
import { backOnPage, controlFill, isAsTyped } from './page-around';
import { solidRole } from './palette-role';
import { flatGrounds } from './page-grounds.core';
import { edgeStrength } from './raised-paper.core';
import { remember } from './remember';

/**
 * EVERY COLOUR OF A NOTICE, CALCULATED FROM THE THEME (FUT-8233).
 *
 * An Alert, a Banner, a Toast and a Sonner toast are one thing to a theme: a ground of a role's hue,
 * the words and the marks on it, and what a pointer lays between the two. This file paints the ground
 * and calculates each ink on it with `inkFor`, at the number the theme declares, once per theme. Both
 * renderers read it, and no file of the family mixes a colour or states a ratio of its own.
 *
 * An ink is asked for in every state the notice is drawn in, on every colour that may lie under it
 * there. One that already reads is the theme's own, byte for byte.
 */

/** What is read of a theme, on either renderer. */
export interface NoticeTheme extends InkTheme {
  palette: InkTheme['palette'] & { mode: 'light' | 'dark'; text: { primary: string; secondary: string }; primary: { main: string }; divider: string };
}

/** A palette role, or the neutral greys. */
export interface NoticeRole {
  main: string;
  light?: string;
  dark?: string;
}

/** The numbers the family is drawn with: shares of a hue, never a contrast. */
export const NOTICE = {
  /** The Alert's opaque tint and the ink of the same hue: MUI's own `standard` recipe. */
  semantic: { tint: { light: 0.9, dark: 0.8 }, ink: 0.6, borderAlpha: 0.35 },
  glass: { backgroundAlpha: 0.85, borderAlpha: 0.4 },
  gradient: { stopAlpha: 0.9, shimmerAlpha: 0.2 },
  glow: { alpha: 0.3, brightness: 1.05 },
  pulse: 0.2,
  /** What a pointer lays over the ground, of the mode's absolute. */
  hover: 0.06,
  press: 0.2,
  /** The fainter ink a gradient's sweep is also judged with: what keeps its ends clear of the title's own limit. */
  quiet: 0.9,
  /** How much of its ink each quieter part keeps, before the theme's number is asked. */
  mark: 0.9,
  close: 0.7,
  control: 0.1,
  line: 0.45,
  banner: { wash: 0.1, border: 0.2 },
  bannerGlass: { paper: 0.1, border: 0.2 },
  toast: { fill: 0.9, ink: 0.6, control: 0.08 },
  toastGlass: { paper: 0.1, border: 0.2 },
} as const;

/** How far the gradient's ink may step under a pointer, which its sweep is judged with. */
export const POINTER_INK_STEP = {
  hover: { black: 0.15, white: 0.2 },
  press: { black: 0.35, white: 0.6 },
} as const;

export const POINTER_STATES = {
  hover: { tintAlpha: NOTICE.hover, inkStep: POINTER_INK_STEP.hover },
  press: { tintAlpha: NOTICE.press, inkStep: POINTER_INK_STEP.press },
} as const;

/** What the gradient's sweep is judged with, at the number `theme` declares. */
export const gradientModel = (theme: Pick<InkTheme, 'contrast'>): GradientModel => ({
  least: resolveContrast(theme.contrast).text,
  ...NOTICE.gradient,
  descriptionOpacity: NOTICE.quiet,
  states: POINTER_STATES,
});

/** The inks of a notice in one state. */
export interface NoticeInks {
  /** The title, the children, a word with no other name. */
  word: string;
  /** The description: the word's own ink, unless the theme has a second one for it. */
  quiet: string;
  /** The role's icon. */
  mark: string;
  /** The close button at rest. */
  close: string;
  /** The close button or a bare control's label, under its own pointer. */
  control: string;
}

export type NoticeState = 'rest' | 'hover' | 'press';

export interface Notice {
  /** What the root is painted in; a gradient's first end, for a renderer with no gradient. */
  ground: string;
  /** The gradient's two ends, opaque. */
  sweep?: readonly [from: string, to: string];
  /** The hairline, where the notice has one. */
  edge?: string;
  inks: Record<NoticeState, NoticeInks>;
  /** The layer a pointer lays over the ground. */
  shade: { hover: string; press: string };
  /** The layer under a control's own pointer. */
  controlWash: string;
  /** The pulse at its strongest. */
  pulse: string;
  /** The halo of a glowing notice. */
  glow: string;
  /** The sheen that crosses a gradient. */
  shimmer: string;
  /** The border of a bare button inside. */
  line: string;
  /** The keyboard's ring, around the notice. */
  ring: string;
  /** Every opaque colour that may lie under what the caller puts inside. */
  stands: readonly string[];
  /** The same with no pointer's shade, for a renderer that lays none. */
  standsAtRest: readonly string[];
}

const night = (theme: NoticeTheme): boolean => theme.palette.mode === 'dark';

/** `ink` at `share` of the opacity it has. */
const faded = (ink: string, share: number): string => alpha(ink, (rgbaValues(ink)[3] ?? 1) * share);

/** `color` as CSS `brightness()` lights it, its opacity kept. */
export const lit = (color: string, factor: number): string => {
  const [r = 0, g = 0, b = 0, a = 1] = rgbaValues(color);
  const values = [r, g, b].map((channel) => Math.min(255, Math.round(channel * factor)));
  return recomposeColor(a < 1 ? { type: 'rgba', values: [...values, a] } : { type: 'rgb', values });
};

/** The opaque colours a notice stands on: the fill of the surface around, under its washes, or the page and its papers, a Card's lifted one by night included. */
export const surroundings = (theme: NoticeTheme): readonly string[] => {
  const fill = isAsTyped(theme) ? controlFill(theme) : undefined;
  const plain = fill?.length ? fill : cardSurfaces(theme);
  return (theme.washes ?? []).reduce<readonly string[]>((under, wash) => paintedOver([wash], under), plain.length > 0 ? plain : flatGrounds(theme));
};

interface Paint {
  ground: string;
  /** The opaque colours under the words at rest. */
  grounds: readonly string[];
  word: string;
  quiet?: string;
  mark: string;
  close?: string;
  /** The see-through layers that come and go over the ground, over a pointer's. */
  overlays?: readonly string[];
  /** Laid under the mark, and in its pulse under the first of the words. */
  halo?: string;
  shade?: { hover: string; press: string };
  controlWash: string;
  hue: string;
  /** What the keyboard's ring is drawn on; the theme's own surroundings unless named. */
  around?: readonly string[];
  edge?: string;
  sweep?: Notice['sweep'];
}

const NO_SHADE = { hover: 'rgba(0, 0, 0, 0)', press: 'rgba(0, 0, 0, 0)' };

/** Every ink of `paint`, held in each state on every colour that may lie under it there. */
const drawn = (theme: NoticeTheme, paint: Paint): Notice => {
  const { ground, grounds, word, hue, edge, sweep, controlWash, halo, shade = NO_SHADE, overlays = [] } = paint;
  const over = (tint?: string): string[] =>
    overlays.reduce<string[]>((under, layer) => [...under, ...paintedOver([layer], under)], tint ? paintedOver([tint], grounds) : [...grounds]);
  const under = { rest: over(), hover: over(shade.hover), press: over(shade.press) };
  const held = (ink: string, on: readonly string[], as?: ContrastLevel): string => inkFor(theme, { ink, on: [[...new Set(on)]], as });
  const haloed = (on: readonly string[]): readonly string[] => (halo ? [...on, ...paintedOver([halo], on)] : on);
  const inksOn = (on: string[]): NoticeInks => ({
    word: held(word, haloed(on)),
    quiet: held(paint.quiet ?? word, haloed(on)),
    mark: held(paint.mark, haloed(on), 'nonText'),
    close: held(paint.close ?? faded(word, NOTICE.close), on, 'nonText'),
    control: held(word, [...on, ...paintedOver([controlWash], on)]),
  });
  const { white } = ABSOLUTE_INK;
  return {
    ground,
    sweep,
    edge,
    shade,
    controlWash,
    inks: { rest: inksOn(under.rest), hover: inksOn(under.hover), press: inksOn(under.press) },
    pulse: alpha(hue, NOTICE.pulse),
    glow: alpha(hue, NOTICE.glow.alpha),
    shimmer: alpha(white, NOTICE.gradient.shimmerAlpha),
    line: alpha(hue, NOTICE.line),
    ring: inkFor(theme, { ink: hue, on: [paint.around ?? surroundings(theme)], as: 'nonText' }),
    stands: [...new Set([...under.rest, ...under.hover, ...under.press])],
    standsAtRest: [...new Set(under.rest)],
  };
};

const notices = remember<Notice>(100);

/** The mode's absolute as the layer a pointer lays; black over a gradient, which moves away from its white ink by night. */
const pointerShade = (ink: string): Paint['shade'] => ({ hover: alpha(ink, NOTICE.hover), press: alpha(ink, NOTICE.press) });

export interface AlertNoticeRequest {
  variant: string | undefined;
  role: NoticeRole;
  glow?: boolean;
  pulse?: boolean;
}

const semanticPaint = (theme: NoticeTheme, { main }: NoticeRole): Omit<Paint, 'controlWash' | 'hue'> => {
  const { tint, ink, borderAlpha } = NOTICE.semantic;
  const dark = night(theme);
  const ground = dark ? darken(main, tint.dark) : lighten(main, tint.light);
  const edge = dark ? edgeStrength(main, ground, theme.palette.background.paper, borderAlpha) : borderAlpha;
  return { ground, grounds: [ground], word: dark ? lighten(main, ink) : darken(main, ink), mark: main, edge: alpha(main, edge) };
};

const glassPaint = (theme: NoticeTheme, around: readonly string[], paper: string): Omit<Paint, 'controlWash' | 'hue'> => {
  const { text, primary, divider } = theme.palette;
  const ground = alpha(paper, NOTICE.glass.backgroundAlpha);
  // The bare paper too: it is what is painted where nothing can be blurred.
  return { ground, grounds: [...paintedOver([ground], around), theme.palette.background.paper], word: text.primary, mark: primary.main, edge: alpha(divider, NOTICE.glass.borderAlpha) };
};

const gradientPaint = (theme: NoticeTheme, { main, light = main, dark = main }: NoticeRole): Omit<Paint, 'controlWash' | 'hue'> => {
  const { paper } = theme.palette.background;
  const basis = gradientBasis(theme.palette.mode, { paper, textPrimary: theme.palette.text.primary, ...ABSOLUTE_INK });
  const { ink, from, to } = deriveGradient(basis, gradientModel(theme), light, dark);
  // Laid on the paper here, and painted opaque: what lies behind the notice never shows through it.
  const [start, end] = [from, to].map((stop) => blend(paper, stop, NOTICE.gradient.stopAlpha)) as [string, string];
  return { ground: start, grounds: sweepPoints(start, end), sweep: [start, end], word: ink, mark: ink };
};

/** An Alert's colours. `theme` is the one AROUND it: its ring and what a `glass` lets through are, all else is on the page again. */
export const alertNotice = (theme: NoticeTheme, { variant, role, glow = false, pulse = false }: AlertNoticeRequest): Notice =>
  notices(JSON.stringify(['alert', variant, role.main, role.light, role.dark, glow, pulse]), () => {
    const gradient = variant === 'gradient';
    const page = backOnPage(theme);
    const around = surroundings(theme);
    const bright = (color: string): string => (glow ? lit(color, NOTICE.glow.brightness) : color);
    const glass = variant === 'glass';
    const paint = gradient ? gradientPaint(page, role) : glass ? glassPaint(page, around, bright(page.palette.background.paper)) : semanticPaint(page, role);
    const { sweep } = paint;
    const absolute = night(page) && !gradient ? ABSOLUTE_INK.white : ABSOLUTE_INK.black;
    return drawn(page, {
      ...paint,
      around,
      ...(!glass && { ground: bright(paint.ground), grounds: paint.grounds.map(bright) }),
      sweep: sweep && [bright(sweep[0]), bright(sweep[1])],
      mark: faded(paint.mark, NOTICE.mark),
      overlays: [...(gradient ? [alpha(ABSOLUTE_INK.white, NOTICE.gradient.shimmerAlpha)] : []), ...(pulse ? [alpha(role.main, NOTICE.pulse)] : [])],
      shade: pointerShade(absolute),
      controlWash: alpha(absolute, NOTICE.control),
      hue: role.main,
    });
  }, theme);

/** A Banner's colours: a wash of the hue over what lies around it, or, with its `banner-glass` class, of the paper. */
export const bannerNotice = (theme: NoticeTheme, { main }: NoticeRole, glass = false): Notice =>
  notices(JSON.stringify(['banner', main, glass]), () => {
    const { palette } = theme;
    const dark = night(theme);
    const ground = glass ? alpha(palette.background.paper, NOTICE.bannerGlass.paper) : alpha(main, NOTICE.banner.wash);
    const hueInk = dark ? lighten(main, NOTICE.semantic.ink) : darken(main, NOTICE.semantic.ink);
    return drawn(theme, {
      ground,
      grounds: paintedOver([ground], surroundings(theme)),
      word: glass ? palette.text.primary : hueInk,
      mark: main,
      halo: alpha(main, NOTICE.control),
      shade: pointerShade(dark ? ABSOLUTE_INK.white : ABSOLUTE_INK.black),
      controlWash: alpha(main, NOTICE.control),
      hue: main,
      edge: glass ? alpha(palette.divider, NOTICE.bannerGlass.border) : alpha(main, NOTICE.banner.border),
    });
  }, theme);

/** A Toast's colours, MUI's `standard` Alert arithmetic; `glass` is the paper, see-through only where the renderer can blur; `mark` the colour of its icon or spinner, the role's unless named. */
export const toastNotice = (theme: NoticeTheme, role: NoticeRole, glass: false | 'blurred' | 'opaque' = false, mark = role.main): Notice =>
  notices(JSON.stringify(['toast', role.main, role.light, glass, mark]), () => {
    const { background, primary } = theme.palette;
    const { fill, ink, control } = NOTICE.toast;
    const hue = role.light ?? role.main;
    const dark = night(theme);
    const solid = dark ? darken(hue, fill) : lighten(hue, fill);
    const paper = glass === 'blurred' ? alpha(background.paper, NOTICE.toastGlass.paper) : background.paper;
    const ground = glass ? paper : solid;
    const word = dark ? lighten(hue, ink) : darken(hue, ink);
    return drawn(theme, {
      ground,
      grounds: glass === 'blurred' ? paintedOver([ground], surroundings(theme)) : [ground],
      word,
      mark: faded(mark, NOTICE.mark),
      close: word,
      controlWash: alpha(word, control),
      hue: role.main,
      edge: glass ? alpha(primary.main, NOTICE.toastGlass.border) : undefined,
    });
  }, theme);

/** A Sonner toast's colours: the theme's own words on its paper, on its page (`minimal`), or on a blurred paper. */
export const sonnerNotice = (theme: NoticeTheme & { palette: { action: { hover: string } } }, variant: 'default' | 'glass' | 'minimal' | 'opaqueGlass', role: NoticeRole): Notice =>
  notices(JSON.stringify(['sonner', variant, role.main]), () => {
    const { background, text, divider, primary, action } = theme.palette;
    const ground = { default: background.paper, opaqueGlass: background.paper, minimal: background.default, glass: alpha(background.paper, NOTICE.toastGlass.paper) }[variant];
    const pane = variant === 'glass' || variant === 'opaqueGlass';
    return drawn(theme, {
      ground,
      grounds: variant === 'glass' ? paintedOver([ground], surroundings(theme)) : [ground],
      word: text.primary,
      quiet: text.secondary,
      mark: role.main,
      close: text.secondary,
      controlWash: action.hover,
      hue: role.main,
      edge: pane ? alpha(primary.main, NOTICE.toastGlass.border) : divider,
    });
  }, theme);

/** A straight sweep of `stops`, as CSS writes it. */
export const sweepImage = (degrees: number, stops: readonly string[]): string => `linear-gradient(${degrees}deg, ${stops.join(', ')})`;

/** A solid button on a notice: the role's own pair, held on its fill at rest and hovered. */
export const solidOnNotice = (theme: Parameters<typeof solidRole>[0], role: Parameters<typeof solidRole>[1]): { fill: string; ink: string; hover: string } => {
  const { main: fill, contrastText: ink, hover } = solidRole(theme, role);
  return { fill, ink, hover };
};

/** A bare label in a role's colour on a notice (`Notice.stands`), at rest and under its own `wash`, and the border around it. */
export const labelOnNotice = (theme: NoticeTheme, main: string, { stands }: Pick<Notice, 'stands'>, washShare = 0.04): { ink: string; wash: string; border: string } => {
  const wash = alpha(main, washShare);
  return { ink: inkFor(theme, { ink: main, on: [[...stands], [alpha(main, 0), wash]] }), wash, border: alpha(main, 0.5) };
};
