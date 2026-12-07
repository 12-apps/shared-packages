/**
 * A resource's FIELDS: the allowlist a diff is redacted against, and the words
 * a reader sees for each field and its values.
 *
 * The two used to be one thing — a list of names — and the viewer printed
 * those names. A key a writer persists is wire vocabulary (`removeZones`,
 * `excepted`), and printing it to an operator who reads another language is
 * the same defect an unlabelled action was: the trail says what changed in
 * words nobody on the screen uses. So a resource may declare its fields as a
 * MAP, field → label, and a field may also word its values; the KEYS of that
 * map are the allowlist, exactly as the list's entries were. The list form
 * keeps working and keeps meaning what it meant: the field renders as its key.
 *
 * Moved out of `vocabulary.ts` with the allowlist checks they extend: that
 * module's subject is the closed sets, and it was at the line ceiling.
 */
import {
  type AuditCopyContext,
  type AuditCopySource,
  readLabel,
  requireLabel,
} from './copy';
import { AuditConfigError, describe } from './errors';

/** One field's words: its label, and optionally a label per value. */
export interface AuditFieldSpec {
  /** What a reader sees instead of the key. */
  readonly label: AuditCopySource<string>;
  /**
   * Words per VALUE, keyed by the value as text (`'north'`, `'3'`, `'true'`).
   * For enum-like fields; a value not listed renders as itself.
   */
  readonly values?: Readonly<Record<string, AuditCopySource<string>>>;
}

/**
 * The fields a resource's diff may carry: a list of names, or a map of name →
 * label (a label, a resolver, or an {@link AuditFieldSpec}). Either way the
 * NAMES are the deny-by-default allowlist.
 */
export type AuditFieldsSpec =
  | readonly string[]
  | Readonly<Record<string, AuditCopySource<string> | AuditFieldSpec>>;

/** The words a boolean value renders as, for every resource. */
export interface AuditBooleansSpec {
  readonly true: AuditCopySource<string>;
  readonly false: AuditCopySource<string>;
}

/** A scalar as a diff carries it. */
type DiffValue = string | number | boolean | null;

/** One field's checked words. */
interface FieldCopy {
  readonly label?: AuditCopySource<string>;
  readonly values: ReadonlyMap<string, AuditCopySource<string>>;
}

/** A resource's checked fields: the allowlist and the words for each. */
export interface FrozenFields {
  readonly allowed: ReadonlySet<string>;
  readonly copy: ReadonlyMap<string, FieldCopy>;
}

const NO_VALUES: ReadonlyMap<string, AuditCopySource<string>> = new Map();

/** One resource's fields, checked — or a config error naming the bad entry. */
export function freezeFields(resource: string, fields: unknown): FrozenFields {
  const path = `resources["${resource}"].fields`;
  const declared = declaredFields(path, fields);
  if (declared.length === 0) {
    throw new AuditConfigError(
      path,
      'must name at least one field — deny-by-default means an empty allowlist ' +
        'drops every field of every diff for this resource, silently, onto an ' +
        'append-only table that then records that something changed without ' +
        'recording what to.',
    );
  }
  const allowed = new Set<string>();
  const copy = new Map<string, FieldCopy>();
  for (const [field, spec] of declared) {
    requireField(path, field, allowed);
    if (spec !== undefined) copy.set(field, fieldCopy(`${path}["${field}"]`, spec));
  }
  return { allowed, copy };
}

/** The `[name, words?]` pairs either declaration form carries. */
function declaredFields(path: string, fields: unknown): [unknown, unknown][] {
  if (Array.isArray(fields)) return fields.map((field: unknown) => [field, undefined]);
  if (typeof fields === 'object' && fields !== null) return Object.entries(fields);
  throw new AuditConfigError(
    path,
    'must be an array of field names, or an object keyed by field name.',
  );
}

/** One allowlist entry, added to the set it will be read back out of. */
function requireField(
  path: string,
  field: unknown,
  allowed: Set<string>,
): asserts field is string {
  if (typeof field !== 'string' || field.trim() === '') {
    throw new AuditConfigError(path, 'every field must be a non-blank string.');
  }
  if (field !== field.trim()) {
    throw new AuditConfigError(
      path,
      `${describe(field)} has surrounding whitespace — declare it as ` +
        `"${field.trim()}". A padded field never matches the key a caller emits, ` +
        'so that column silently disappears from every diff for this resource.',
    );
  }
  if (allowed.has(field)) {
    throw new AuditConfigError(path, `${describe(field)} is declared more than once.`);
  }
  allowed.add(field);
}

/** A field's words, checked the way an action's label is. */
function fieldCopy(path: string, spec: unknown): FieldCopy {
  if (typeof spec === 'object' && spec !== null) {
    const { label, values } = spec as { label?: unknown; values?: unknown };
    return { label: requireLabel(`${path}.label`, label), values: valueCopy(path, values) };
  }
  return { label: requireLabel(path, spec), values: NO_VALUES };
}

/** A field's per-value words, checked. */
function valueCopy(path: string, values: unknown): ReadonlyMap<string, AuditCopySource<string>> {
  if (values === undefined) return NO_VALUES;
  if (typeof values !== 'object' || values === null || Array.isArray(values)) {
    throw new AuditConfigError(`${path}.values`, 'must be an object keyed by value.');
  }
  return new Map(
    Object.entries(values).map(([value, label]) => [
      value,
      requireLabel(`${path}.values["${value}"]`, label),
    ]),
  );
}

/** The vocabulary's boolean words, checked — or `undefined` when it names none. */
export function freezeBooleans(
  booleans: unknown,
): { readonly true: AuditCopySource<string>; readonly false: AuditCopySource<string> } | undefined {
  if (booleans === undefined) return undefined;
  if (typeof booleans !== 'object' || booleans === null) {
    throw new AuditConfigError('booleans', 'must be an object with a `true` and a `false` label.');
  }
  const { true: yes, false: no } = booleans as { true?: unknown; false?: unknown };
  return { true: requireLabel('booleans.true', yes), false: requireLabel('booleans.false', no) };
}

/** What a vocabulary reads a field's words from. */
interface FieldWords {
  readonly fields: ReadonlyMap<string, FrozenFields>;
  readonly booleans: ReturnType<typeof freezeBooleans>;
}

/** A field's label for one reader; its key when nothing names it. */
export function readFieldLabel(
  words: FieldWords,
  resourceType: string,
  field: string,
  context: AuditCopyContext,
): string {
  return readLabel(words.fields.get(resourceType)?.copy.get(field)?.label, field, context);
}

/**
 * A value as a reader sees it: the field's own word for it, then the
 * vocabulary's word for a boolean, then the value as text.
 */
export function readValueLabel(
  words: FieldWords,
  resourceType: string,
  field: string,
  value: DiffValue,
  context: AuditCopyContext,
): string {
  const text = String(value);
  const own = words.fields.get(resourceType)?.copy.get(field)?.values.get(text);
  if (own !== undefined) return readLabel(own, text, context);
  if (typeof value === 'boolean' && words.booleans) {
    return readLabel(words.booleans[value ? 'true' : 'false'], text, context);
  }
  return text;
}
