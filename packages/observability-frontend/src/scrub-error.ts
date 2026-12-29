/**
 * What a caller reports, made safe to hand to a reporter this package does not
 * own: no more than the web's event would carry, and nothing that throws.
 *
 * On the web the Sentry SDK turns an error into an event and `scrub` runs on
 * that event, so an error's own properties never leave. A host's reporter gets
 * the error OBJECT, and an HTTP client's error keeps the response body on it,
 * which is where a payer's name and tax id sit. So the error handed over has
 * what the event has: its class, name, message and stack, and the errors it
 * links. The text is left alone, as on the web: redaction is by key.
 *
 * Every read of the caller's value is guarded. A report is made from a `catch`
 * or an error boundary, where a getter that throws, or a revoked proxy, would
 * otherwise hide the failure being reported.
 *
 * The same error reported again is handed over as the same object, because a
 * reporter tells what it already sent by the mark it left on it.
 */
import { scrub } from "./scrub";
import { scrubUrl } from "./scrub-url.native";

/** Stands in for what threw when it was read. */
const UNREADABLE = "[unreadable]";
/** Stands in for an object past the depth `scrub` redacts to: it would hand that over as it is. */
const TRUNCATED = "[truncated]";
/** Stands in for a message, stack or name that is an object, whose content is not text to send. */
const NOT_TEXT = "[not text]";
/** The depth `scrub` walks to. */
const MAX_DEPTH = 6;
/** The Sentry SDK's limit: an error and at most five it links, however it links them. */
const MAX_ERRORS = 6;

/** What every error owns: its text. An error with nothing else has nothing to take off. */
const ERROR_TEXT = new Set<PropertyKey>(["message", "stack", "name"]);

/**
 * Sentry's mark on a value it sent. The host's Sentry also meets errors on its
 * own (its global handler gets the ORIGINAL a caller rethrew), so the mark is
 * kept equal on the original and on what stands in for it.
 */
const SENTRY_MARK = "__sentry_captured__";

/** What was handed over in place of each original, to hand over again. */
const handed = new WeakMap<object, object>();

/** What the reporter wrote, while it had it, on an error handed over as itself. */
const marks = new WeakMap<object, Map<PropertyKey, unknown>>();

/** What `read` returns, or `fallback` when it throws. */
export function readOr<T>(read: () => T, fallback: T): T {
  try {
    return read();
  } catch {
    return fallback;
  }
}

/** `instanceof` asks a proxy for its prototype, so it throws on a revoked one. */
function isError(value: unknown): value is Error {
  return readOr(() => value instanceof Error, false);
}

/** What the noise filter matches: the web reads the message and the frames' files, both in here. */
export function textOf(value: unknown): string {
  if (typeof value === "string") return value;
  if (!isError(value)) return "";
  return `${textField(value, "message")} ${textField(value, "stack")}`;
}

/** A field of an error as text, by the web SDK's rules; an object's content never is. */
function textField(error: Error, key: "message" | "stack" | "name"): string {
  return readOr(() => {
    const text: unknown = error[key];
    const held = key === "message" ? heldMessage(text) : undefined;
    if (held !== undefined) return held;
    if (text === undefined || text === null) return "";
    return typeof text === "object" || typeof text === "function" ? NOT_TEXT : String(text);
  }, UNREADABLE);
}

/** How many frames the SDK takes off the top, which React Native's own errors say. A number, or nothing. */
function framesToPop(error: Error): number | undefined {
  const count = readOr<unknown>(() => (error as { framesToPop?: unknown }).framesToPop, undefined);
  return typeof count === "number" && Number.isFinite(count) ? count : undefined;
}

/** The message of an error event put where the message goes: `message.error.message`. */
function heldMessage(message: unknown): string | undefined {
  const text = (message as { error?: { message?: unknown } | null } | null | undefined)?.error?.message;
  return typeof text === "string" ? text : undefined;
}

/**
 * Hand `value` to `send`, scrubbed: an error as an error, anything else as data.
 *
 * An error reported before goes out as the same object, filled again from what
 * the original holds NOW. That is what the web does, where the original itself
 * is reported each time, and nothing goes out that was not just scrubbed.
 */
export function handOver(value: unknown, send: (scrubbed: unknown) => void): void {
  if (!isError(value)) {
    send(scrubData(value));
    return;
  }
  const scrubbed = scrubError(value, new Map(), handed.get(value));
  copyMark(value, scrubbed);
  try {
    send(scrubbed);
  } finally {
    if (scrubbed === value) keepMarks(value);
    else copyMark(scrubbed, value);
  }
}

function copyMark(from: Error, to: Error): void {
  if (from === to) return;
  readOr(() => {
    if ((from as unknown as Record<string, unknown>)[SENTRY_MARK] === true) define(to, SENTRY_MARK, true);
  }, undefined);
}

/** `value` had nothing but its text when it was handed over, so what else it has now is the reporter's. */
function keepMarks(value: Error): void {
  readOr(() => {
    const keys = Reflect.ownKeys(value).filter((key) => !ERROR_TEXT.has(key));
    marks.set(value, new Map(keys.map((key) => [key, (value as unknown as Record<PropertyKey, unknown>)[key]])));
  }, undefined);
}

/**
 * Data with its personal fields redacted, each `url` in it cut to its path (a
 * breadcrumb's too, at any depth), and markers for what could not be read or
 * lies too deep.
 */
export function scrubData(value: unknown): unknown {
  return scrub(plain(value, 0, new WeakSet()));
}

/** A copy holding no getter and no proxy, so that nothing after it can throw. Sees what `scrub` sees. */
function plain(value: unknown, depth: number, seen: WeakSet<object>): unknown {
  if (value === null || typeof value !== "object") return value;
  if (depth > MAX_DEPTH) return TRUNCATED;
  if (seen.has(value)) return "[circular]";
  seen.add(value);

  return readOr<unknown>(() => {
    const field = (key: string | number): unknown => {
      const item = readOr<unknown>(() => (value as Record<string | number, unknown>)[key], UNREADABLE);
      return key === "url" && typeof item === "string" ? scrubUrl(item) : plain(item, depth + 1, seen);
    };
    if (Array.isArray(value)) return Array.from({ length: value.length }, (_, index) => field(index));
    return Object.fromEntries(Object.keys(value).map((key) => [key, field(key)]));
  }, UNREADABLE);
}

/**
 * An error that carries nothing but readable text comes back as the SAME
 * object. Any other comes back as a copy of its class, in `before` when the
 * error was handed over already.
 *
 * `sent` maps each error met to what stands in for it, so a loop of causes ends.
 */
function scrubError(error: Error, sent: Map<Error, Error>, before?: object): Error {
  const known = sent.get(error);
  if (known) return known;
  if (isTextAlone(error)) {
    sent.set(error, error);
    return error;
  }

  const copy = (before as Error | undefined) ?? new Error();
  // Only what is reported: a copy made for a link never replaces the one that was marked.
  // Nor an error that takes no mark: the web reports a frozen one every time.
  if (sent.size === 0 && readOr(() => Object.isExtensible(error), false)) handed.set(error, copy);
  // Before the links below, so an error that is its own cause ends.
  sent.set(error, copy);
  Reflect.setPrototypeOf(copy, readOr(() => Object.getPrototypeOf(error) as object, Error.prototype));
  define(copy, "message", textField(error, "message"));
  define(copy, "stack", textField(error, "stack"));
  define(copy, "name", textField(error, "name"));
  defineOrDrop(copy, "framesToPop", framesToPop(error));

  const cause = readOr<unknown>(() => error.cause, undefined);
  defineOrDrop(copy, "cause", isError(cause) && hasRoom(cause, sent) ? scrubError(cause, sent) : undefined);
  defineOrDrop(copy, "errors", linkedErrors(error, sent));
  return copy;
}

/** The errors of an `AggregateError`, those that are errors; undefined when it is not one. */
function linkedErrors(error: Error, sent: Map<Error, Error>): Error[] | undefined {
  return readOr<Error[] | undefined>(() => {
    const items = (error as { errors?: unknown }).errors;
    if (!Array.isArray(items)) return undefined;
    const linked: Error[] = [];
    for (let index = 0; index < items.length; index += 1) {
      const item = readOr<unknown>(() => items[index] as unknown, undefined);
      if (isError(item) && hasRoom(item, sent)) linked.push(scrubError(item, sent));
    }
    return linked;
  }, undefined);
}

function hasRoom(error: Error, sent: Map<Error, Error>): boolean {
  return sent.has(error) || sent.size < MAX_ERRORS;
}

function isTextAlone(error: Error): boolean {
  return readOr(
    () =>
      Reflect.ownKeys(error).every((key) => ERROR_TEXT.has(key) || isMark(error, key)) &&
      typeof error.message === "string" &&
      typeof error.name === "string" &&
      (error.stack === undefined || typeof error.stack === "string"),
    false,
  );
}

/** A key for the SDK: a frame count, or one the reporter wrote and still holding what it wrote. */
function isMark(error: Error, key: PropertyKey): boolean {
  const value = (error as unknown as Record<PropertyKey, unknown>)[key];
  if (key === SENTRY_MARK && value === true) return true;
  if (key === "framesToPop" && framesToPop(error) !== undefined) return true;
  const kept = marks.get(error);
  return kept !== undefined && kept.has(key) && Object.is(kept.get(key), value);
}

/** Never throws, not even on a target the reporter froze. */
function define(target: object, key: string, value: unknown): void {
  Reflect.defineProperty(target, key, { value, enumerable: false, configurable: true, writable: true });
}

function defineOrDrop(target: object, key: string, value: unknown): void {
  if (value === undefined) Reflect.deleteProperty(target, key);
  else define(target, key, value);
}
