import { blend, darken, decomposeColor, getContrastRatio, getLuminance, lighten } from '../../../tokens/color';
import { isTranslucent } from '../../../tokens/hold-contrast';
import type { RendererTheme } from '../../../tokens/renderer-theme';
import type { ScheduleBlockTone } from './ScheduleGrid.types';

/**
 * THE BLOCK TONES, WITH NO RENDERER BEHIND THEM (FUT-7827): which colour each
 * tone's fill, ink and border take. The web writes them as CSS
 * (`./schedule-tones.ts`), the native grid as view styles
 * (`./block-paint.native.ts`), so one tone reads the same on both.
 */

/** WCAG AA for a block's text (12px, not large): every tone's ink clears it on its ground. */
export const TONE_TEXT_CONTRAST = 4.5;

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

/** What a block filled with `fill` is seen as: the fill, over its cell where the fill is none or see-through. */
export function blockGround(theme: RendererTheme, fill: string): string {
  if (fill === 'transparent') return cellGround(theme);
  return isTranslucent(fill) ? flatten(cellGround(theme), fill) : fill;
}

/** The first ink that reads at {@link TONE_TEXT_CONTRAST} on `ground`; none does, the one that reads best. */
export function readableInk(ground: string, candidates: readonly string[]): string {
  let best = candidates[0] ?? '';
  let bestRatio = -1;
  for (const ink of candidates) {
    const ratio = getContrastRatio(flatten(ground, ink), ground);
    if (ratio >= TONE_TEXT_CONTRAST) return ink;
    if (ratio > bestRatio) [best, bestRatio] = [ink, ratio];
  }
  return best;
}

/** `color`, then ten steps of it towards whichever end reads on `ground` — the hue kept as long as it can be. */
function deepening(color: string, ground: string): string[] {
  const toward = getLuminance(ground) > LUMINANCE_MIDPOINT ? darken : lighten;
  return Array.from({ length: 11 }, (_, step) => (step === 0 ? color : toward(color, step / 10)));
}

/** Where black and white read equally well on a ground (WCAG luminance). */
const LUMINANCE_MIDPOINT = 0.179;

/**
 * The signal's readable ink on a ground that is not its own colour: its deep
 * step on a light ground, its light step on a dark one, deepened further until
 * it reads at 4.5:1 (MUI's `warning.dark` is 3.6:1 on a light cell).
 */
export function signalInk(theme: RendererTheme, signal: 'warning' | 'success', ground: string): string {
  const step = theme.palette.mode === 'dark' ? theme.palette[signal].light : theme.palette[signal].dark;
  return readableInk(ground, deepening(step, ground));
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
  return readableInk(fill, [incumbent, theme.palette.text.primary, black, white]);
}

/** The fill, ink and border of `tone`; `dashedPlan` is the ruler's escala block. */
export function blockTonePaint(theme: RendererTheme, tone: ScheduleBlockTone, grounds: ScheduleToneGrounds, dashedPlan = false): BlockTonePaint {
  const { warning, success, text, action } = theme.palette;
  switch (tone) {
    case 'late':
      return { background: warning.main, ink: inkOnFill(theme, warning.main, warning.contrastText, grounds), border: warning.main, dashed: false };
    case 'away':
    case 'uncovered':
      return { background: 'transparent', ink: signalInk(theme, 'warning', cellGround(theme)), border: warning.main, dashed: true };
    case 'onduty':
      return { background: grounds.onduty(), ink: text.primary, border: success.main, dashed: false };
    case 'plan':
    default:
      return dashedPlan
        ? { background: action.hover, ink: text.primary, border: text.secondary, dashed: true }
        : { background: grounds.raised(), ink: text.primary, border: grounds.raisedEdge(), dashed: false };
  }
}

/**
 * An OPAQUE ground for a ruler block's label where the block's own fill is
 * not opaque (the dashed plan's faint wash, the away / uncovered outline): the
 * fill flattened over the cell's ground, so the label reads the same and
 * whatever the track draws under the block — the "agora" line — never shows
 * through the text (FUT-3831). An opaque fill needs none: `undefined`.
 */
export function dashedLabelGround(theme: RendererTheme, tone: ScheduleBlockTone): string | undefined {
  if (tone === 'away' || tone === 'uncovered') return cellGround(theme);
  if (tone === 'plan') return flatten(cellGround(theme), theme.palette.action.hover);
  return undefined;
}

/** The thin bar under a ruler row that says the shift is really running. */
export function actualBarColor(theme: RendererTheme): string {
  return theme.palette.success.main;
}
