import { blend, darken, decomposeColor, lighten } from '../../../tokens/color';
import { resolveContrast } from '../../../tokens/contrast.core';
import { worstRatio } from '../../../tokens/hold-contrast';
import { ABSOLUTE_INK } from '../../../tokens/ink.core';
import { pageAround, surfaceAround, type Surfaced, type SurfaceKeys } from '../../../tokens/page-around';
import type { RendererTheme } from '../../../tokens/renderer-theme';
import type { ScheduleBlockTone } from './ScheduleGrid.types';

/**
 * THE BLOCK TONES, WITH NO RENDERER BEHIND THEM (FUT-7827): which colour each
 * tone's fill, ink and border take. The web writes them as CSS
 * (`./schedule-tones.ts`), the native grid as view styles
 * (`./block-paint.native.ts`), so one tone reads the same on both.
 */

/** A renderer's theme, and what a surface around it (a gradient Card, a filled Box) says of what lies behind. */
type SurroundedTheme = RendererTheme & Surfaced & SurfaceKeys & { pageTheme?: RendererTheme & Surfaced };

/** The theme for what is drawn on an opaque ground of the page's own colours, whatever surface is around it. */
const onPage = (theme: SurroundedTheme): RendererTheme => pageAround(theme) ?? theme;

/** A break's stripes and the ground they lie on: both the page's, for the ground is opaque and hides whatever surface is around it. */
export function breakInks(theme: SurroundedTheme): { ink: string; ground: string } {
  const { action, background } = onPage(theme).palette;
  return { ink: action.disabled, ground: background.default };
}

/** A translucent colour as it shows over an opaque `ground`. */
function flatten(ground: string, overlay: string): string {
  const { values, type } = decomposeColor(overlay);
  const opacity = type.endsWith('a') ? (values[3] ?? 1) : 1;
  return blend(ground, overlay, opacity);
}

/** The ground a block with no fill of its own sits on: a cell (or a track) over the page. */
export function cellGround(theme: RendererTheme): string {
  return flatten(theme.palette.background.default, theme.palette.action.hover);
}

/** The first ink that reads at `min` (the theme's `contrast.text`) on every one of `grounds`; none does, the one that reads best. */
function readableInk(grounds: readonly string[], candidates: readonly string[], min: number): string {
  let best = candidates[0] ?? '';
  let bestRatio = -1;
  for (const ink of candidates) {
    const ratio = worstRatio(ink, grounds, min);
    if (ratio >= min) return ink;
    if (ratio > bestRatio) [best, bestRatio] = [ink, ratio];
  }
  return best;
}

/** `color`, then ten steps of it towards whichever end reads on `grounds` — the hue kept as long as it can be. */
function deepening(color: string, grounds: readonly string[], min: number): string[] {
  const toward = readableInk(grounds, [ABSOLUTE_INK.black, ABSOLUTE_INK.white], min) === ABSOLUTE_INK.black ? darken : lighten;
  return Array.from({ length: 11 }, (_, step) => (step === 0 ? color : toward(color, step / 10)));
}

/**
 * The signal's readable ink on a ground that is not its own colour: its deep
 * step on a light ground, its light step on a dark one, deepened further until
 * it reads at the theme's `contrast.text` (MUI's `warning.dark` is 3.6:1 on a light cell).
 *
 * The ground is what the theme says is behind the part: the surface around it, else the page. A caller
 * cannot name another; it only says which `wash` of its own lies between the two.
 */
export function signalInk(theme: SurroundedTheme, signal: 'warning' | 'success', wash?: string): string {
  const behind = surfaceAround(theme)?.grounds ?? [theme.palette.background.default];
  const grounds = wash === undefined ? behind : behind.map((ground) => flatten(ground, wash));
  const { text } = resolveContrast(theme.contrast);
  const step = theme.palette.mode === 'dark' ? theme.palette[signal].light : theme.palette[signal].dark;
  return readableInk(grounds, deepening(step, grounds, text), text);
}

/**
 * The colours a tone needs that the shared palette does not hold: a web host
 * may state its own (`theme.uiSurfaces`, `theme.uiSoftSignal`). Read only by the
 * tone that draws with them.
 */
export interface ScheduleToneGrounds {
  /** The soft success ground of a shift that is running. */
  onduty: () => string;
  /** A raised chip's ground, and the edge that is 3:1 on it. */
  raised: () => string;
  raisedEdge: () => string;
  absolutes: () => { black: string; white: string };
}

/** How one tone is painted: a 1px border, solid or dashed, round a fill. */
export interface BlockTonePaint {
  background: string;
  ink: string;
  border: string;
  dashed: boolean;
}

/**
 * The ink on a solid signal fill: the palette's own `contrastText` when it
 * reads (a host's brand decision), else the page's own text, else black or
 * white — MUI's default `warning` has white at 3.1:1 on its orange; the
 * prototype writes it in the dark ink.
 */
function inkOnFill(theme: RendererTheme, fill: string, incumbent: string, grounds: ScheduleToneGrounds): string {
  const { black, white } = grounds.absolutes();
  return readableInk([fill], [incumbent, theme.palette.text.primary, black, white], resolveContrast(theme.contrast).text);
}

/** The fill, ink and border of `tone`; `dashedPlan` is the ruler's escala block. */
export function blockTonePaint(theme: SurroundedTheme, tone: ScheduleBlockTone, grounds: ScheduleToneGrounds, dashedPlan = false): BlockTonePaint {
  const { warning, text, action } = theme.palette;
  switch (tone) {
    case 'late':
      return { background: warning.main, ink: inkOnFill(theme, warning.main, warning.contrastText, grounds), border: warning.main, dashed: false };
    case 'away':
    case 'uncovered':
      return { background: 'transparent', ink: signalInk(theme, 'warning', action.hover), border: warning.main, dashed: true };
    case 'onduty':
      return { background: grounds.onduty(), ink: onPage(theme).palette.text.primary, border: onPage(theme).palette.success.main, dashed: false };
    case 'plan':
    default:
      return dashedPlan
        ? { background: action.hover, ink: text.primary, border: text.secondary, dashed: true }
        : { background: grounds.raised(), ink: onPage(theme).palette.text.primary, border: grounds.raisedEdge(), dashed: false };
  }
}

/**
 * An OPAQUE ground for a ruler block's label where the block's own fill is
 * not opaque (the dashed plan's faint wash, the away / uncovered outline): the
 * fill flattened over the page's cell, so the label reads the same and
 * whatever the track draws under the block — the "agora" line — never shows
 * through the text (FUT-3831). An opaque fill needs none: `undefined`. The ground
 * is the page's, so its ink is too: on a gradient Card the block's own ink is another.
 */
export function dashedLabel(theme: SurroundedTheme, tone: ScheduleBlockTone): { ground: string; ink: string } | undefined {
  const page = onPage(theme);
  const { action, text } = page.palette;
  if (tone === 'away' || tone === 'uncovered') return { ground: cellGround(page), ink: signalInk(page, 'warning', action.hover) };
  if (tone === 'plan') return { ground: flatten(cellGround(page), action.hover), ink: text.primary };
  return undefined;
}

/** The thin bar under a ruler row that says the shift is really running. */
export function actualBarColor(theme: RendererTheme): string {
  return theme.palette.success.main;
}
