import { SCROLL_AIM_SLACK, SCROLL_LANDED_SLACK } from './SettingsLayout.metrics';

/** The strip as last measured, and which chip has to be in view. */
export interface StripMeasure {
  /** Every chip's width, in order; `undefined` while one has not been laid out. */
  readonly widths: readonly (number | undefined)[];
  readonly index: number;
  readonly strip: number;
  /** The width of everything in the strip; `undefined` until it has been laid out. */
  readonly content: number | undefined;
  readonly gap: number;
  readonly start: number;
  readonly end: number;
}

/**
 * Where the strip scrolls for the chip at `index` to sit at its centre, clamped
 * to what it can scroll; `undefined` until everything is measured.
 *
 * Added up from the widths rather than read from the chip's own `x`:
 * react-native-web reports a layout only when a SIZE changes, so the `x` of a
 * chip pushed along by a wider one before it would be stale. Those widths come
 * rounded to whole pixels, so over a long list their sum can end several pixels
 * past the real end. The content's own width is rounded once, and an aim the
 * strip cannot reach would look like a stop short of it.
 */
export function centredOffset({ widths, index, strip, content, gap, start, end }: StripMeasure): number | undefined {
  if (index < 0 || strip <= 0 || content === undefined) return undefined;
  let edge = start;
  let centre = 0;
  for (const [at, width] of widths.entries()) {
    if (width === undefined) return undefined;
    if (at > 0) edge += gap;
    if (at === index) centre = edge + width / 2;
    edge += width;
  }
  // The sum still counts: a shorter list is known here before its content is laid out.
  return Math.max(0, Math.min(centre - strip / 2, Math.min(edge + end, content) - strip));
}

/** One reported scroll position, and the furthest the strip could scroll then. */
export interface ScrollReport {
  readonly offset: number;
  readonly furthest: number;
}

/** A scroll of the strip's own that has not settled yet. */
interface Glide {
  /** Where it is going; absent from a change of sections until the strip sets off for the open one. */
  readonly aim?: number;
  /** The visitor did something that may have stopped it. */
  readonly touched?: boolean;
  /** The end it is judged against, once it has been reported ({@link endFor}). */
  readonly end?: number;
}

const landed = (offset: number, on: number): boolean => Math.abs(offset - on) <= SCROLL_LANDED_SLACK;

/**
 * The end a glide is judged against. An end that pushed the strip back can move
 * away again before the verdict: while the strip still rests on it, that end
 * counts, or the push would look like the visitor's own stop.
 */
const endFor = ({ end }: Glide, { offset, furthest }: ScrollReport): number =>
  end !== undefined && landed(offset, Math.max(0, end)) ? end : furthest;

/**
 * Tells the visitor's scroll from the strip's own.
 *
 * The strip is at rest or gliding. A move from rest is the visitor's, unless
 * the browser pushed the strip back to a nearer end. A glide is judged once, by
 * where it settles: on its aim or the real end it was the strip's own, and short
 * of that the visitor stopped it. What the visitor does during a glide decides
 * nothing, because a browser drops some of those gestures; it only makes a new
 * centring wait for that verdict.
 */
export class StripCourse {
  private at: ScrollReport = { offset: 0, furthest: Infinity };
  private glide: Glide | undefined;
  private taken = false;

  /** Whether the strip may move itself: not once the visitor has it, nor while that is undecided. */
  get free(): boolean {
    return !this.taken && !this.glide?.touched;
  }

  /** The open section or the sections changed: the strip may move itself again. */
  release(): void {
    this.taken = false;
    // A shorter list pushes the strip back before it reports that. Only at its start is it surely where it was.
    if (this.glide || this.at.offset > 0) this.glide = {};
  }

  /** Sets off for `target`; false when the strip is already there or on its way. */
  headFor(target: number): boolean {
    const { glide } = this;
    if (glide ? Math.abs(target - (glide.aim ?? NaN)) < SCROLL_AIM_SLACK : landed(this.at.offset, target)) return false;
    this.glide = { aim: target };
    return true;
  }

  /** A gesture that may move the strip. From rest, the move it makes says so itself. */
  touch(): void {
    if (this.glide) this.glide = { ...this.glide, touched: true };
  }

  /** A finger took the strip, whatever a glide comes to. */
  drag(): void {
    this.taken = true;
  }

  report(now: ScrollReport): void {
    const { offset } = this.at;
    if (this.glide) {
      this.glide = { ...this.glide, end: endFor(this.glide, now) };
    } else {
      // Kept where it came to rest, or a slow scroll would pass a pixel at a time.
      if (landed(now.offset, offset)) return;
      const pushedBack = now.offset < offset && now.offset >= now.furthest - SCROLL_LANDED_SLACK;
      if (!pushedBack) this.taken = true;
    }
    this.at = now;
  }

  /** The strip stopped moving. True when a centring may have waited for it. */
  settle(): boolean {
    const { glide } = this;
    const { offset, furthest } = this.at;
    this.glide = undefined;
    // The strip stops at a nearer end that came up on its way.
    const end = glide?.end ?? furthest;
    if (glide?.aim !== undefined && !landed(offset, Math.max(0, Math.min(glide.aim, end)))) this.taken = true;
    return glide?.touched === true;
  }
}
