import {
  darken,
  decomposeColor,
  getContrastRatio,
  getLuminance,
  hslToRgb,
  lighten,
  recomposeColor,
} from './color';
import { edgeOnSurfaces, type GroundedTheme, inkOn, keptOn } from './hold-contrast';
import { ABSOLUTE_INK } from './ink.core';

/**
 * THE FIELD EDGE, WITH NO RENDERER BEHIND IT.
 *
 * The argument for why an outlined control cannot draw its resting boundary
 * from `alpha(theme.palette.divider, 0.23)` is in `./field-edge.ts`, next to
 * the MUI-typed `fieldEdge` the web components call. This file is the WALK
 * itself, over two colour strings, so the native renderer can run it too:
 * `Input.native.tsx` and `Select.native.tsx` have no MUI `Theme` to pass and no
 * `@mui/material/styles` to import, and a second copy of the walk beside them
 * is a second answer to "where is this field's border" waiting to drift.
 *
 * `./color` is a faithful port of MUI's colour manipulator (asserted equal to
 * it in `./__tests__/color.test.ts`), so the string this returns is the string
 * the web has always emitted.
 *
 * `min` is always the caller's to pass: the contrast a control's own boundary owes the surface behind
 * it (WCAG 2.1 SC 1.4.11), as the theme declares it (`contrast.nonText`). See `./field-edge.ts`.
 */

/** How far one step of the walk moves, and how many steps before it gives up. */
const STEP = 0.05;
const MAX_STEPS = 20;

/** A colour's red, green, blue and alpha, with `hsl()` converted on the way. */
function channels(colour: string): [number, number, number, number] {
  const decomposed = decomposeColor(colour);
  const rgb = decomposed.type.startsWith('hsl') ? decomposeColor(hslToRgb(colour)) : decomposed;
  const [r, g, b, a] = rgb.values;
  return [r ?? 0, g ?? 0, b ?? 0, a ?? 1];
}

/**
 * A colour as an opaque `rgb()`, with any translucency resolved against
 * `surface`.
 *
 * Needed because `getContrastRatio` reads the channels it is given and ignores
 * the alpha, so handing it an `rgba()` measures a colour nobody sees.
 */
function flatten(colour: string, surface: string): string {
  const [r, g, b, alpha] = channels(colour);
  if (alpha >= 1) return recomposeColor({ type: 'rgb', values: [r, g, b] });

  const [baseR, baseG, baseB] = channels(surface);
  const blend = (fg: number, bg: number): number => Math.round(alpha * fg + (1 - alpha) * bg);
  return recomposeColor({
    type: 'rgb',
    values: [blend(r, baseR), blend(g, baseG), blend(b, baseB)],
  });
}

/**
 * The resting boundary a control draws on `surface`, from the theme's own
 * `divider` as the seed: the seed itself when it already clears
 * `min`, otherwise the nearest tone of it that does.
 */
export function resolveFieldEdge(divider: string, surface: string, min: number): string {
  const ground = flatten(surface, '#FFFFFF');
  const seed = flatten(divider, ground);
  if (getContrastRatio(seed, ground) >= min) return seed;

  // Away from the surface, whichever way that is — so one rule serves both
  // modes, and a dark card in a light theme is still handled by the pair rather
  // than by `palette.mode`.
  const away = getLuminance(ground) > 0.5 ? darken : lighten;
  for (let step = 1; step <= MAX_STEPS; step += 1) {
    // From the SEED each time rather than compounding the previous result, so
    // the walk lands on the nearest passing tone instead of overshooting past it.
    const candidate = away(seed, step * STEP);
    if (getContrastRatio(candidate, ground) >= min) return candidate;
  }
  // Unreachable for any real surface — black clears 21:1 on white and white
  // clears it on black — but a caller must never be handed `undefined`.
  return getLuminance(ground) > 0.5 ? '#000000' : '#FFFFFF';
}

/** What an edge reads of a theme: its divider, its paper and what lies behind the control. */
export type EdgeTheme = GroundedTheme & { grounds?: readonly string[]; palette: { divider: string } };

/** `edge`, chosen on the control's own paper, kept from sinking into the stops of a gradient Card around it that moved. */
export const keptEdge = ({ palette, grounds, typedOn }: EdgeTheme, edge: string, min: number): string => {
  if (!grounds || !typedOn) return edge;
  const away = getLuminance(flatten(palette.background.paper, '#FFFFFF')) > 0.5 ? ABSOLUTE_INK.black : ABSOLUTE_INK.white;
  return keptOn(edge, away, { grounds, typedOn }, min);
};

/** The resting boundary of a control that paints `surface` itself: {@link resolveFieldEdge} there, {@link keptEdge} on what is behind. */
export const paperEdge = (theme: EdgeTheme, min: number, surface = theme.palette.background.paper): string =>
  keptEdge(theme, resolveFieldEdge(theme.palette.divider, surface, min), min);

/**
 * The resting boundary of a control in `theme`: {@link resolveFieldEdge} on the paper, or, where the theme
 * is calculated on other grounds (`heldOn`, inside a gradient Card), the divider held at `min` on those.
 */
export function controlEdge(theme: EdgeTheme, min: number): string {
  const { palette: { divider, background }, heldOn } = theme;
  if (!heldOn) return paperEdge(theme, min);
  return edgeOnSurfaces(inkOn(divider, background.paper), heldOn, ABSOLUTE_INK, min);
}

/** The finer step {@link resolveFieldEdgeOnAll} refines with, once the coarse walk is not enough. */
const FINE_STEP = 0.01;
const FINE_STEPS = 100;

/** WCAG relative luminance with no rounding (`getLuminance` rounds to three places, as MUI's does). */
function exactLuminance(colour: string): number {
  const [r, g, b] = channels(colour)
    .slice(0, 3)
    .map((value) => {
      const c = value / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

/**
 * The lowest contrast `colour` has against any of `grounds`, measured without
 * the rounding: a tone the rounded ratio calls 3.000 can read 2.996 off the
 * screen (`#777777` on `#5e1113`), and a reviewer measures the screen.
 */
const weakestContrast = (colour: string, grounds: readonly string[]): number => {
  const lum = exactLuminance(colour);
  return Math.min(
    ...grounds.map((ground) => {
      const other = exactLuminance(ground);
      return (Math.max(lum, other) + 0.05) / (Math.min(lum, other) + 0.05);
    }),
  );
};

/**
 * The first tone `away` from `seed`, in fine steps, that clears every ground,
 * or `null` when none on that side does.
 */
const walkToClear = (
  seed: string,
  away: (colour: string, amount: number) => string,
  grounds: readonly string[],
  min: number,
): string | null => {
  for (let step = 1; step <= FINE_STEPS; step += 1) {
    const candidate = away(seed, step * FINE_STEP);
    if (weakestContrast(candidate, grounds) >= min) return candidate;
  }
  return null;
};

/**
 * The resting boundary for a control that can sit on SEVERAL grounds — a
 * setting's switch, drawn on a card (`background.paper`) or flat on the page
 * (`background.default`) — at `min` or more against every one of them
 * (FUT-6181).
 *
 * `surfaces[0]` is the control's own surface. The seed is flattened against
 * it, as {@link resolveFieldEdge} does, so a translucent divider gives a
 * neutral tone and not one tinted by a coloured page.
 *
 * - Where {@link resolveFieldEdge}'s answer for `surfaces[0]` already clears
 *   every ground, that answer is returned unchanged: a theme whose page is its
 *   paper (or a page the edge already clears) sees nothing move.
 * - Otherwise the walk goes on from the seed in finer steps, away from the
 *   first surface on the seed's own side of it, to the nearest tone that
 *   clears them all; failing that, on the other side. The finer step is
 *   what keeps the answer the NEAREST tone: one coarse step can overshoot a
 *   light ground by half a ratio point.
 * - Grounds on opposite sides of mid-grey (a white card on a near-black page)
 *   can leave no tone on the walk that clears both. Then the first surface's
 *   own answer is returned: the control keeps its ratio on its own surface, as
 *   before, rather than trading it for a tone that fails everywhere.
 *   Grounds on ONE side of mid-grey — every theme's paper and page — always
 *   clear: the walk ends at black on a light pair and white on a dark one.
 */
export function resolveFieldEdgeOnAll(divider: string, surfaces: readonly [string, ...string[]], min: number): string {
  const [surface] = surfaces;
  const grounds = surfaces.map((each) => flatten(each, '#FFFFFF'));
  const first = grounds[0] as string;
  const own = resolveFieldEdge(divider, surface, min);
  // Where every ground is the first surface's luminance, the first surface is
  // `resolveFieldEdge`'s to judge, rounding included: re-measuring it unrounded
  // moved a 3.000 tone on a page that IS the paper (`#2e2e2e` on `#457f86`).
  // Once another ground counts, every ground is read off the screen, the paper
  // included, so a tone at 2.996 on the paper walks on.
  const others = grounds.filter((ground) => exactLuminance(ground) !== exactLuminance(first));
  if (others.length === 0 || weakestContrast(own, grounds) >= min) return own;

  const seed = flatten(divider, first);
  // Away from the first surface on the SEED's side of it first, so a dark seed
  // on a mid-tone paper darkens rather than crossing the paper to a light tone;
  // then the other side, for a page no tone on the seed's side can clear
  // (`#2e2e2e` on `#808080` over a `#000000` page).
  const seedLum = exactLuminance(seed);
  const firstLum = exactLuminance(first);
  const darker = seedLum === firstLum ? getLuminance(first) > 0.5 : seedLum < firstLum;
  const [nearSide, farSide] = darker ? [darken, lighten] : [lighten, darken];
  return walkToClear(seed, nearSide, grounds, min) ?? walkToClear(seed, farSide, grounds, min) ?? own;
}
