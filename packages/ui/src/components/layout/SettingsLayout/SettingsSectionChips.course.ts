import { SCROLL_AIM_SLACK } from './SettingsLayout.metrics';

/** How far a reported offset may miss a course, in px: a device rounds to its own pixels. */
const OFF_COURSE = 1;

/** The strip as last measured, and which chip has to be in view. */
export interface StripMeasure {
  /** Every chip's width, in order; `undefined` while one has not been laid out. */
  readonly widths: readonly (number | undefined)[];
  readonly index: number;
  readonly strip: number;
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
 * chip pushed along by a wider one before it would be stale.
 */
export function centredOffset({ widths, index, strip, gap, start, end }: StripMeasure): number | undefined {
  if (index < 0 || strip <= 0) return undefined;
  let edge = start;
  let centre = 0;
  for (const [at, width] of widths.entries()) {
    if (width === undefined) return undefined;
    if (at > 0) edge += gap;
    if (at === index) centre = edge + width / 2;
    edge += width;
  }
  return Math.max(0, Math.min(centre - strip / 2, edge + end - strip));
}

/** One reported scroll position, and the furthest the strip could scroll then. */
export interface ScrollReport {
  readonly offset: number;
  readonly furthest: number;
}

/**
 * Tells the visitor's scroll from the strip's own.
 *
 * The strip knows where it sent itself, so its own scroll only reports offsets
 * between where it was and where it is going. A report outside that stretch is
 * the visitor's (a wheel, a scrollbar, the keyboard), and so is any drag. One
 * inside it can be either after a gesture that may have stopped the strip's own
 * scroll, so that is told by whether the strip still arrived.
 */
export class StripCourse {
  private position = 0;
  private aim = 0;
  private low = 0;
  private high = 0;
  private taken = false;
  private furthest = Infinity;
  private doubted = false;
  private restart = false;

  /** Whether the visitor has scrolled since {@link release}. */
  get visitorScrolled(): boolean {
    return this.taken || this.stopped;
  }

  /** The open section or the sections changed: the strip may move itself again. */
  release(): void {
    this.restart = this.stopped;
    this.doubted = false;
    this.taken = false;
  }

  /** Sets off for `target`; false when the strip is already there or on its way. */
  headFor(target: number): boolean {
    if (!this.restart && Math.abs(target - this.aim) < SCROLL_AIM_SLACK) return false;
    if (this.resting && Math.abs(target - this.position) < SCROLL_AIM_SLACK) {
      this.settle(target);
      return false;
    }
    // The old aim stays in the stretch: a report of the scroll this one replaces can still arrive.
    this.low = Math.min(this.position, this.aim, target);
    this.high = Math.max(this.position, this.aim, target);
    this.aim = target;
    this.restart = false;
    return true;
  }

  /** The visitor has the strip. */
  drag(): void {
    this.taken = true;
    this.settle(this.position);
  }

  /** A gesture that may stop the strip's own scroll: a browser drops some of them until that scroll is over. */
  doubt(): void {
    this.doubted = !this.resting;
  }

  report({ offset, furthest }: ScrollReport): void {
    this.position = offset;
    this.furthest = furthest;
    if (this.arrived) {
      this.settle(this.aim, this.end);
      return;
    }
    if (offset >= this.low - OFF_COURSE && offset <= this.high + OFF_COURSE) return;
    // Content that got narrower, or a strip that got wider, pushes the strip back to its new end by itself.
    const pushedBack = offset < this.low && offset >= furthest - OFF_COURSE;
    if (!pushedBack) this.taken = true;
    this.settle(offset);
  }

  private get resting(): boolean {
    return this.low === this.high;
  }

  /** Where the aim ends up: widths come rounded to whole pixels, so their sum can aim past the real end. */
  private get end(): number {
    return Math.min(this.aim, this.furthest);
  }

  private get arrived(): boolean {
    return Math.abs(this.position - this.end) <= OFF_COURSE;
  }

  /** A doubted scroll that has not arrived: the visitor stopped it, and has the strip where it is now. */
  private get stopped(): boolean {
    return this.doubted && !this.arrived;
  }

  /** At rest at `offset`, short of `aim` when the strip ends before it. */
  private settle(aim: number, offset = aim): void {
    this.aim = aim;
    this.low = offset;
    this.high = offset;
    this.doubted = false;
    this.restart = false;
  }
}
