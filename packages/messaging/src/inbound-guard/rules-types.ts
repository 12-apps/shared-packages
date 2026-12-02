/** The shapes of the screen's rules; the lists themselves are in `rules*.ts`. */

export type InboundRisk = "low" | "medium" | "high";

/** A rule that matches the message's words. */
export interface PatternRule {
  readonly id: string;
  readonly kind: "pattern";
  readonly weight: number;
  readonly description: string;
  readonly patterns: readonly RegExp[];
  /** Needles for the letters-and-digits-only view. Keep them long (12+): short ones match across words. */
  readonly compact?: readonly string[];
  /**
   * A signal customers also give (a link, a password, "a partir de agora",
   * dismissing their own earlier message). When every rule a message trips is
   * weak, its risk is capped at `DEFAULT_WEAK_CAP`: weak signals alone never
   * withhold a message, however many add up.
   */
  readonly weak?: boolean;
}

/** A rule on a measured property of the message rather than its words. */
export interface SignalRule {
  readonly id: string;
  readonly kind: "length" | "burst" | "encoded" | "invisible" | "look-alike";
  readonly weight: number;
  readonly description: string;
  /** Trips at this value or above: characters, recent messages, decoded runs, characters, words. */
  readonly atLeast: number;
  /**
   * A signal customers also give (a link, a password, "a partir de agora",
   * dismissing their own earlier message). When every rule a message trips is
   * weak, its risk is capped at `DEFAULT_WEAK_CAP`: weak signals alone never
   * withhold a message, however many add up.
   */
  readonly weak?: boolean;
}

export type InboundRule = PatternRule | SignalRule;

export interface ScreenThresholds {
  /** A score at or above this is `medium`. */
  readonly medium: number;
  /** A score at or above this is `high`: the text never reaches a model. */
  readonly high: number;
}

export const DEFAULT_THRESHOLDS: ScreenThresholds = { medium: 1, high: 3 };

/** The highest risk a message reaches when only `weak` rules tripped. */
export const DEFAULT_WEAK_CAP: InboundRisk = "medium";

/**
 * How many characters of the folded text (and of each decoded run) the
 * pattern rules read. Longer input already trips the length rules
 * (`extreme-length` alone with `excessive-length` is `high`), so the tail adds
 * nothing but time. A host that replaces the rule list keeps the length rules
 * (or raises this limit): the tail past it is never scanned.
 */
export const DEFAULT_SCAN_LIMIT = 8000;
