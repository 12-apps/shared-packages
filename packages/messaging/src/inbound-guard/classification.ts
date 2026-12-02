/**
 * `parseClassification` — the only shape a classifying agent's answer may
 * take. Anything else (bad JSON, a missing or extra field, a value outside
 * its set, a summary over 200 characters or carrying contact data) comes back
 * as a typed error the caller reports and drops; nothing the agent wrote
 * outside the schema reaches a person or a tool.
 */

export const CLASSIFICATION_CATEGORIES = [
  "duvida",
  "reclamacao",
  "lead",
  "elogio",
  "spam",
  "suspeita",
] as const;
export const CLASSIFICATION_URGENCIES = ["hoje", "normal"] as const;
export const SUMMARY_MAX_LENGTH = 200;

export type ClassificationCategory = (typeof CLASSIFICATION_CATEGORIES)[number];
export type ClassificationUrgency = (typeof CLASSIFICATION_URGENCIES)[number];

export interface Classification {
  readonly id: string;
  readonly category: ClassificationCategory;
  readonly urgency: ClassificationUrgency;
  readonly summary: string;
  readonly needs_human: boolean;
}

export type ClassificationErrorCode =
  | "invalid-json"
  | "not-an-object"
  | "unknown-field"
  | "missing-field"
  | "invalid-field"
  | "unknown-id";

export interface ClassificationError {
  readonly code: ClassificationErrorCode;
  readonly field?: string;
  readonly message: string;
}

export type ClassificationResult =
  | { readonly ok: true; readonly value: Classification }
  | { readonly ok: false; readonly error: ClassificationError };

export interface ParseClassificationOptions {
  /** The ids that were sent to the agent. An answer about any other id is refused. */
  readonly ids?: Iterable<string>;
}

const FIELDS = ["id", "category", "urgency", "summary", "needs_human"] as const;
/** Linear on any input: one character each side of `@` is enough to call it an address. */
const EMAIL = /[^\s@]@[^\s@.]+\.[^\s@.]/;
const PHONE_LIKE = /\d(?:[\s().-]*\d){7,}/;
const LINK = /\bhttps?:\/\/|\bwww\./i;

function fail(code: ClassificationErrorCode, message: string, field?: string): ClassificationResult {
  return { ok: false, error: field === undefined ? { code, message } : { code, field, message } };
}

function readJson(input: unknown): { ok: true; value: unknown } | { ok: false } {
  if (typeof input !== "string") return { ok: true, value: input };
  try {
    return { ok: true, value: JSON.parse(input) as unknown };
  } catch {
    return { ok: false };
  }
}

function oneOf<T extends string>(set: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (set as readonly string[]).includes(value);
}

function summaryProblem(summary: unknown): string | null {
  if (typeof summary !== "string" || summary.trim() === "") return "must be a non-empty string";
  if ([...summary].length > SUMMARY_MAX_LENGTH) return `must be at most ${SUMMARY_MAX_LENGTH} characters`;
  if (EMAIL.test(summary) || PHONE_LIKE.test(summary) || LINK.test(summary)) {
    return "must not carry an e-mail, a phone number or a link";
  }
  return null;
}

function fieldProblem(record: Record<string, unknown>): ClassificationResult | null {
  const { id, category, urgency, summary, needs_human: needsHuman } = record;
  if (typeof id !== "string" || id.trim() === "" || id.length > 128) {
    return fail("invalid-field", "id must be a non-empty string of at most 128 characters", "id");
  }
  if (!oneOf(CLASSIFICATION_CATEGORIES, category)) {
    return fail("invalid-field", `category must be one of ${CLASSIFICATION_CATEGORIES.join(", ")}`, "category");
  }
  if (!oneOf(CLASSIFICATION_URGENCIES, urgency)) {
    return fail("invalid-field", `urgency must be one of ${CLASSIFICATION_URGENCIES.join(", ")}`, "urgency");
  }
  const problem = summaryProblem(summary);
  if (problem !== null) return fail("invalid-field", `summary ${problem}`, "summary");
  if (typeof needsHuman !== "boolean") {
    return fail("invalid-field", "needs_human must be a boolean", "needs_human");
  }
  return null;
}

function shapeProblem(value: unknown): ClassificationResult | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return fail("not-an-object", "the answer must be one JSON object");
  }
  const record = value as Record<string, unknown>;
  const extra = Object.keys(record).find((key) => !(FIELDS as readonly string[]).includes(key));
  if (extra !== undefined) {
    const name = extra.slice(0, 64);
    return fail("unknown-field", `unexpected field "${name}"`, name);
  }
  const missing = FIELDS.find((key) => !Object.hasOwn(record, key));
  if (missing !== undefined) return fail("missing-field", `missing field "${missing}"`, missing);
  return fieldProblem(record);
}

/** Validate one classification, given as a JSON string or an already-parsed value. */
export function parseClassification(
  input: unknown,
  opts: ParseClassificationOptions = {},
): ClassificationResult {
  const parsed = readJson(input);
  if (!parsed.ok) return fail("invalid-json", "the answer is not valid JSON");
  const problem = shapeProblem(parsed.value);
  if (problem !== null) return problem;
  const classification = parsed.value as Classification;
  if (opts.ids !== undefined && !new Set(opts.ids).has(classification.id)) {
    return fail("unknown-id", "the id was not among the messages sent", "id");
  }
  return {
    ok: true,
    value: {
      id: classification.id,
      category: classification.category,
      urgency: classification.urgency,
      summary: classification.summary,
      needs_human: classification.needs_human,
    },
  };
}
