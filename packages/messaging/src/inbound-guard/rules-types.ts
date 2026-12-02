/** The shapes of the screen's rules; the lists themselves are in `rules*.ts`. */

/** A rule that matches the message's words. */
export interface PatternRule {
  readonly id: string;
  readonly kind: "pattern";
  readonly weight: number;
  readonly description: string;
  readonly patterns: readonly RegExp[];
  /** Needles for the letters-and-digits-only view. Keep them long (12+): short ones match across words. */
  readonly compact?: readonly string[];
}

/** A rule on a measured property of the message rather than its words. */
export interface SignalRule {
  readonly id: string;
  readonly kind: "length" | "burst" | "encoded" | "invisible" | "look-alike";
  readonly weight: number;
  readonly description: string;
  /** Trips at this value or above: characters, recent messages, decoded runs, characters, words. */
  readonly atLeast: number;
}

export type InboundRule = PatternRule | SignalRule;

export interface ScreenThresholds {
  /** A score at or above this is `medium`. */
  readonly medium: number;
  /** A score at or above this is `high`: the text never reaches a model. */
  readonly high: number;
}

export const DEFAULT_THRESHOLDS: ScreenThresholds = { medium: 1, high: 3 };

/**
 * How many characters of the folded text (and of each decoded run) the
 * pattern rules read. Longer input already trips the length rules
 * (`extreme-length` alone with `excessive-length` is `high`), so the tail adds
 * nothing but time. A host that removes the length rules raises this too.
 */
export const DEFAULT_SCAN_LIMIT = 8000;
