/**
 * `@12-apps/messaging/inbound-guard` — a channel-agnostic screen for
 * untrusted inbound text, run BEFORE a model reads it: normalize, score,
 * wrap as quoted data (or withhold), and validate what the model answers.
 * Pure functions, no I/O; the host decides what a `high` message triggers.
 */

export {
  normalizeInbound,
  foldForMatching,
  type NormalizedInbound,
  type DecodedRun,
  type EncodingKind,
} from "./normalize";
export {
  DEFAULT_INBOUND_RULES,
  DEFAULT_SCAN_LIMIT,
  DEFAULT_THRESHOLDS,
  DEFAULT_WEAK_CAP,
  type InboundRule,
  type PatternRule,
  type SignalRule,
  type ScreenThresholds,
} from "./rules";
export {
  screenInbound,
  riskOf,
  capWeak,
  type InboundRisk,
  type ScreenOptions,
  type ScreenResult,
} from "./screen";
export {
  wrapForAgent,
  wrapRuleLine,
  randomDelimiter,
  DelimiterCollisionError,
  type InboundForAgent,
  type WrapOptions,
  type WrappedEntry,
  type WrappedBatch,
} from "./wrap";
export {
  parseClassification,
  CLASSIFICATION_CATEGORIES,
  CLASSIFICATION_URGENCIES,
  SUMMARY_MAX_LENGTH,
  type Classification,
  type ClassificationCategory,
  type ClassificationUrgency,
  type ClassificationError,
  type ClassificationErrorCode,
  type ClassificationResult,
  type ParseClassificationOptions,
} from "./classification";
