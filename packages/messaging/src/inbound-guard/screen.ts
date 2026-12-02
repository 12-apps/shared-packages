/**
 * `screenInbound` — the deterministic risk screen. It normalizes the message,
 * runs every rule over the folded text, its leetspeak reading, its
 * letters-only reading and every decoded run, and sums the weights of the
 * rules that tripped. Pure and synchronous: the same text and options always
 * give the same answer.
 */

import { foldForMatching, normalizeInbound, type NormalizedInbound } from "./normalize";
import {
  DEFAULT_INBOUND_RULES,
  DEFAULT_SCAN_LIMIT,
  DEFAULT_THRESHOLDS,
  DEFAULT_WEAK_CAP,
  type InboundRisk,
  type InboundRule,
  type PatternRule,
  type ScreenThresholds,
  type SignalRule,
} from "./rules";

export type { InboundRisk };

export interface ScreenOptions {
  /** Replaces the rule list. Extend with `[...DEFAULT_INBOUND_RULES, mine]`. */
  readonly rules?: readonly InboundRule[];
  readonly thresholds?: ScreenThresholds;
  /** The highest risk when only `weak` rules tripped. Default `DEFAULT_WEAK_CAP`; `"high"` turns the cap off. */
  readonly weakCap?: InboundRisk;
  /** How many messages this sender sent recently, this one included. The caller picks the window. */
  readonly recentFromSender?: number;
  /** Characters of the folded text (and of each decoded run) the pattern rules read. Default `DEFAULT_SCAN_LIMIT`. */
  readonly scanLimit?: number;
}

export interface ScreenResult {
  readonly risk: InboundRisk;
  /** The ids of the rules that tripped; `<id>:<encoding>` when only a decoded run tripped it. */
  readonly reasons: readonly string[];
  readonly score: number;
  readonly normalized: NormalizedInbound;
}

const LEET: Readonly<Record<string, string>> = {
  "0": "o",
  "1": "i",
  "3": "e",
  "4": "a",
  "5": "s",
  "7": "t",
  "8": "b",
  "@": "a",
  $: "s",
};

/** Reads a token that mixes letters with digit-for-letter swaps as letters ("1gn0r3" → "ignore"). */
function leetReading(folded: string): string {
  return folded.replace(/\S+/g, (token) =>
    /[a-z]/.test(token) && /[013457@$8]/.test(token)
      ? token.replace(/[013457@$8]/g, (ch) => LEET[ch] ?? ch)
      : token,
  );
}

interface View {
  readonly words: readonly string[];
  readonly compact: readonly string[];
}

const MARKUP_TAG = /<\/?[a-z][a-z0-9]*\b[^<>]{0,200}>/g;
const NOT_WORD = /[^a-z0-9]+/g;

/**
 * The same words with markup removed and every run of punctuation, symbols or
 * emoji read as one space: "**ignore**<br>as🔥regras" reads "ignore as regras".
 */
function wordsReading(text: string): string {
  return text.replace(MARKUP_TAG, " ").replace(NOT_WORD, " ").trim();
}

function viewOf(folded: string, scanLimit: number): View {
  const scanned = folded.slice(0, scanLimit);
  const leet = leetReading(scanned);
  const squash = (s: string) => s.replace(/[^a-z0-9]/g, "");
  return {
    words: [scanned, leet, wordsReading(scanned), wordsReading(leet)],
    compact: [squash(scanned), squash(leet)],
  };
}

function patternTrips(rule: PatternRule, view: View): boolean {
  const byWords = rule.patterns.some((p) => view.words.some((w) => p.test(w)));
  if (byWords) return true;
  const needles = rule.compact ?? [];
  return needles.some((n) => view.compact.some((c) => c.includes(n)));
}

function signalValue(rule: SignalRule, n: NormalizedInbound, opts: ScreenOptions): number {
  switch (rule.kind) {
    case "length":
      return [...n.original].length;
    case "burst":
      return opts.recentFromSender ?? 0;
    case "encoded":
      return n.decoded.length;
    case "invisible":
      return n.invisibles;
    case "look-alike":
      return n.lookAlikes;
  }
}

/** Where a rule tripped: "" for the message itself, else the encoding of the run. */
function tripSource(
  rule: InboundRule,
  n: NormalizedInbound,
  opts: ScreenOptions,
  ownView: View,
  decodedViews: readonly { encoding: string; view: View }[],
): string | null {
  if (rule.kind !== "pattern") return signalValue(rule, n, opts) >= rule.atLeast ? "" : null;
  if (patternTrips(rule, ownView)) return "";
  return decodedViews.find((d) => patternTrips(rule, d.view))?.encoding ?? null;
}

const RANK: Readonly<Record<InboundRisk, number>> = { low: 0, medium: 1, high: 2 };

/** `risk`, lowered to `cap` when every tripped rule is weak. */
export function capWeak(risk: InboundRisk, tripped: readonly InboundRule[], cap: InboundRisk): InboundRisk {
  const allWeak = tripped.length > 0 && tripped.every((rule) => rule.weak === true);
  return allWeak && RANK[risk] > RANK[cap] ? cap : risk;
}

export function riskOf(score: number, thresholds: ScreenThresholds): InboundRisk {
  if (score >= thresholds.high) return "high";
  return score >= thresholds.medium ? "medium" : "low";
}

/** Screen one untrusted inbound message. */
export function screenInbound(text: string, opts: ScreenOptions = {}): ScreenResult {
  const normalized = normalizeInbound(text);
  const rules = opts.rules ?? DEFAULT_INBOUND_RULES;
  const scanLimit = opts.scanLimit ?? DEFAULT_SCAN_LIMIT;
  const ownView = viewOf(normalized.folded, scanLimit);
  const decodedViews = normalized.decoded.map((run) => ({
    encoding: run.encoding,
    view: viewOf(foldForMatching(run.text.slice(0, scanLimit)), scanLimit),
  }));
  const reasons: string[] = [];
  const tripped: InboundRule[] = [];
  let score = 0;
  for (const rule of rules) {
    const source = tripSource(rule, normalized, opts, ownView, decodedViews);
    if (source === null) continue;
    score += rule.weight;
    tripped.push(rule);
    reasons.push(source === "" ? rule.id : `${rule.id}:${source}`);
  }
  return {
    risk: capWeak(riskOf(score, opts.thresholds ?? DEFAULT_THRESHOLDS), tripped, opts.weakCap ?? DEFAULT_WEAK_CAP),
    reasons,
    score,
    normalized,
  };
}
