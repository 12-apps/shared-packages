/*
 * THE LIST'S RAILS, SIZED WITHOUT A GRID. React Native has no CSS grid, so the
 * native list (`list-card-group.native.tsx`) resolves the same track strings
 * the web hands to `grid-template-columns` (`list-card-rails.core.ts`) into
 * pixel widths itself, from each slot's measured content: every row then sets
 * the same width on the same slot, and the columns line up by construction as
 * the web's subgrid makes them. Pure numbers: no react-native, no DOM.
 *
 * Covered: px, rem and em (16px, `cssLengthToPx`), %, `fr`, `auto`, `max-content`, `min-content`,
 * `fit-content(…)` and `minmax(min, max)` of those. A content keyword sizes to
 * the widest measured content of that slot across the list's rows (a native
 * text has no separate min-content, so the three read the same measure).
 */

import { cssLengthToPx } from "../../../tokens/css-units";

/** One side of a track: a fixed length, a share of the spare width, or its content. */
export type TrackSize = { kind: "fixed"; length: number } | { kind: "fr"; fr: number } | { kind: "content" };

/** A track as `minmax(min, max)`. */
export interface Track {
  min: TrackSize;
  max: TrackSize;
}

const CONTENT: TrackSize = { kind: "content" };
const ZERO: TrackSize = { kind: "fixed", length: 0 };

function parseSize(raw: string, width: number): TrackSize {
  const text = raw.trim();
  if (/^(auto|max-content|min-content)$/.test(text) || text.startsWith("fit-content")) return CONTENT;
  const value = Number.parseFloat(text);
  if (Number.isNaN(value)) return CONTENT;
  if (text.endsWith("fr")) return { kind: "fr", fr: value };
  if (text.endsWith("%")) return { kind: "fixed", length: (value / 100) * width };
  // Every other length reads as the theme reads one: px as is, rem and em against the 16px root.
  return { kind: "fixed", length: cssLengthToPx(text, 0) };
}

/**
 * One `grid-template-columns` entry as a {@link Track}. A bare `Nfr` floors at
 * zero (the web's `minmax(auto, Nfr)` floors at the content's min-content,
 * which a native text cannot report apart from its whole width).
 */
export function parseTrack(spec: string, width = 0): Track {
  const minmax = /^minmax\((.*),(.*)\)$/.exec(spec.trim());
  if (minmax != null) {
    const min = parseSize(minmax[1] as string, width);
    return { min: min.kind === "fr" ? ZERO : min, max: parseSize(minmax[2] as string, width) };
  }
  const size = parseSize(spec, width);
  return size.kind === "fr" ? { min: ZERO, max: size } : { min: size, max: size };
}

/** Does this track's width depend on what its slot holds? Only such a slot is measured. */
export function sizedByContent(spec: string | null): boolean {
  if (spec == null) return false;
  const track = parseTrack(spec);
  return track.min.kind === "content" || track.max.kind === "content";
}

/** One slot's part in the resolution. */
export interface TrackInput {
  /** The track string, or `null` for a slot that is not in the row at all. */
  spec: string | null;
  /** The widest content measured in this slot across the list's rows, px. */
  measure: number;
  /**
   * Drop the track when no row fills it (`measure` 0): it takes no width and
   * no gap, as the web group drops an empty gutter (`list-card-group-tracks`).
   */
  droppable?: boolean;
}

/** The resolved row: each slot's width, and whether it is in the row at all. */
export interface ResolvedTracks {
  widths: number[];
  shown: boolean[];
  /** The gap before each slot: none before the first shown one or a dropped one. */
  gaps: number[];
}

const sized = (size: TrackSize, measure: number): number =>
  size.kind === "fixed" ? size.length : size.kind === "content" ? measure : 0;

/** Grows the non-flexible tracks from their floor toward their ceiling, sharing `free` by what each lacks. */
function growToLimits(widths: number[], limits: readonly (number | null)[], free: number): number {
  const lack = limits.map((limit, index) => (limit == null ? 0 : Math.max(0, limit - (widths[index] as number))));
  const total = lack.reduce((sum, value) => sum + value, 0);
  if (free <= 0 || total === 0) return free;
  const given = Math.min(free, total);
  lack.forEach((value, index) => {
    widths[index] = (widths[index] as number) + (value * given) / total;
  });
  return free - given;
}

/**
 * Shares what is left among the `fr` tracks by weight. A track whose floor is
 * above its share keeps its floor and leaves the sharing, and the rest share
 * again (the CSS flexible-length rule).
 */
function shareFlexible(widths: number[], weights: readonly (number | null)[], free: number): void {
  let flexible = weights.flatMap((weight, index) => (weight == null || weight <= 0 ? [] : [index]));
  const floor = (indexes: readonly number[]): number => indexes.reduce((sum, index) => sum + (widths[index] as number), 0);
  let pool = free + floor(flexible);
  while (flexible.length > 0 && pool > 0) {
    const unit = pool / flexible.reduce((sum, index) => sum + (weights[index] as number), 0);
    const floored = flexible.filter((index) => (widths[index] as number) > (weights[index] as number) * unit);
    if (floored.length === 0) {
      // eslint-disable-next-line no-restricted-syntax -- bounded: a row has at most a dozen tracks, and each pass of the outer loop removes at least one
      for (const index of flexible) widths[index] = (weights[index] as number) * unit;
      return;
    }
    pool -= floor(floored);
    flexible = flexible.filter((index) => !floored.includes(index));
  }
}

/**
 * Every slot's width in a row `width` px wide, with `gap` px between the
 * tracks that are in it. Content wider than the row overflows, as a grid's
 * does: a floor is never paid for by squeezing a value.
 */
export function resolveTracks(inputs: readonly TrackInput[], width: number, gap: number): ResolvedTracks {
  const shown = inputs.map((input) => input.spec != null && !(input.droppable === true && input.measure <= 0));
  const tracks = inputs.map((input, index) => (shown[index] ? parseTrack(input.spec as string, width) : null));
  const measure = (index: number): number => (inputs[index] as TrackInput).measure;
  const widths = tracks.map((track, index) => (track == null ? 0 : sized(track.min, measure(index))));
  const first = shown.indexOf(true);
  const gaps = inputs.map((_, index) => (shown[index] && index > first ? gap : 0));
  const free = width - [...gaps, ...widths].reduce((sum, value) => sum + value, 0);
  const limits = tracks.map((track, index) =>
    track == null || track.max.kind === "fr" ? null : Math.max(sized(track.max, measure(index)), widths[index] as number),
  );
  const left = growToLimits(widths, limits, free);
  shareFlexible(
    widths,
    tracks.map((track) => (track != null && track.max.kind === "fr" ? track.max.fr : null)),
    left,
  );
  return { widths, shown, gaps };
}

/**
 * How a content-sized slot's box sits in its track, from the track's width and
 * the content's own width last measured (`null` before the first measure):
 *
 * - `measure`: free at its own width (the floor of any measure);
 * - `squeezed`: the track is narrower than the content (a `minmax(0, auto)`
 *   caption on a narrow row), so the box is held to the track and its text
 *   ends in an ellipsis, as the web's grid item does;
 * - `fill`: an `fr` track wider than the content (the meta rail), so the box
 *   stretches over the track and its pairs spread, as the web's grid item does.
 */
export type SlotMode = "measure" | "squeezed" | "fill";

/** Half a pixel either way is the same width: layout rounds. */
const SAME = 0.5;

export function slotMode(spec: string, width: number, own: number | null): SlotMode {
  if (own == null) return "measure";
  if (width < own - SAME) return "squeezed";
  return parseTrack(spec).max.kind === "fr" && width > own + SAME ? "fill" : "measure";
}

/**
 * Whether a layout of `measured` px is the content's own width. A held box
 * says so only when the content came out narrower than the track, a stretched
 * one only when it came out wider; anything else is the track's width.
 */
export function layoutIsOwnWidth(mode: SlotMode, measured: number, width: number): boolean {
  if (mode === "squeezed") return measured < width - SAME;
  if (mode === "fill") return measured > width + SAME;
  return true;
}
