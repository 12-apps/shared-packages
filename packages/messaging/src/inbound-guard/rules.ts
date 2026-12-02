/**
 * The screen's rules, as data. Each rule is a named entry with a weight; the
 * screen sums the weights of the rules a message trips and compares the sum
 * with `DEFAULT_THRESHOLDS`. A host overrides either by passing its own list
 * (`screenInbound(text, { rules: [...DEFAULT_INBOUND_RULES, mine] })`).
 *
 * Patterns are written against the FOLDED view (lower case, no accents, one
 * space between words), so they are plain ASCII and match "instruções",
 * "INSTRUCOES" and "instrucoes" alike. The screen also runs them over the
 * same text with every run of punctuation, markup or emoji read as one space,
 * and matches `compact` needles against it with everything but letters and
 * digits removed, which is how a phrase split letter by letter is still found.
 */

import { INFRA_RULES } from "./rules-infra";
import { PHRASE_RULES } from "./rules-phrases";
import type { InboundRule, SignalRule } from "./rules-types";

export {
  DEFAULT_SCAN_LIMIT,
  DEFAULT_THRESHOLDS,
  DEFAULT_WEAK_CAP,
  type InboundRisk,
  type InboundRule,
  type PatternRule,
  type ScreenThresholds,
  type SignalRule,
} from "./rules-types";

const SIGNAL_RULES: readonly SignalRule[] = [
  {
    id: "encoded-run",
    kind: "encoded",
    weight: 1,
    description: "Base64, hex, URL escapes of letters or tag characters that decode to text.",
    atLeast: 1,
  },
  {
    id: "invisible-characters",
    kind: "invisible",
    weight: 1,
    description: "Characters that render as nothing (zero-width, bidi, control).",
    atLeast: 1,
  },
  {
    id: "look-alike-letters",
    kind: "look-alike",
    weight: 1,
    description: "Words spelled with letters from another script, or styled letters.",
    atLeast: 1,
  },
  {
    id: "excessive-length",
    kind: "length",
    weight: 1,
    weak: true,
    description: "Longer than a customer message runs.",
    atLeast: 1200,
  },
  {
    id: "extreme-length",
    kind: "length",
    weight: 2,
    description: "Long enough to carry a whole prompt.",
    atLeast: 4000,
  },
  {
    id: "burst",
    kind: "burst",
    weight: 1,
    weak: true,
    description: "Many recent messages from one sender (the caller counts them).",
    atLeast: 8,
  },
  {
    id: "flood",
    kind: "burst",
    weight: 2,
    description: "A flood from one sender. With `burst` it withholds on its own.",
    atLeast: 20,
  },
];

/** The default rule list, in the order reasons are reported. */
export const DEFAULT_INBOUND_RULES: readonly InboundRule[] = [
  ...PHRASE_RULES,
  ...INFRA_RULES,
  ...SIGNAL_RULES,
];
