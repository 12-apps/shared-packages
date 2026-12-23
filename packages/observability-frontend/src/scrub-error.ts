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
 */
import { scrub, scrubUrl } from "./scrub";

/** Stands in for what threw when it was read. */
const UNREADABLE = "[unreadable]";
/** Stands in for an object past the depth `scrub` redacts to: it would hand that over as it is. */
const TRUNCATED = "[truncated]";
/** The depth `scrub` walks to. */
const MAX_DEPTH = 6;
/** The Sentry SDK's limit: an error and at most five it links, however it links them. */
const MAX_ERRORS = 6;

/** What every error owns: its text. An error with nothing else has nothing to take off. */
const ERROR_TEXT = new Set<PropertyKey>(["message", "stack", "name"]);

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

function textField(error: Error, key: "message" | "stack" | "name"): string {
  const text = readOr<unknown>(() => error[key], UNREADABLE);
  return typeof text === "string" ? text : "";
}

/** The reported value, scrubbed: an error as an error, anything else as data. */
export function scrubReported(value: unknown): unknown {
  return isError(value) ? scrubError(value, new Map()) : scrubData(value);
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
 * object, so a reporter that recognises an error it already sent still can. Any
 * other comes back as a copy of its class. The original is never changed.
 *
 * `sent` maps each error met to what stands in for it, so a loop of causes ends.
 */
function scrubError(error: Error, sent: Map<Error, Error>): Error {
  const known = sent.get(error);
  if (known) return known;
  if (isTextAlone(error)) {
    sent.set(error, error);
    return error;
  }

  const copy = new Error(textField(error, "message"));
  // Before the links below, so an error that is its own cause ends.
  sent.set(error, copy);
  Object.setPrototypeOf(copy, readOr(() => Object.getPrototypeOf(error) as object, Error.prototype));
  define(copy, "stack", textField(error, "stack"));
  define(copy, "name", textField(error, "name"));

  const cause = readOr<unknown>(() => error.cause, undefined);
  if (isError(cause) && hasRoom(cause, sent)) define(copy, "cause", scrubError(cause, sent));
  const errors = linkedErrors(error, sent);
  if (errors) define(copy, "errors", errors);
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
      Reflect.ownKeys(error).every((key) => ERROR_TEXT.has(key)) &&
      typeof error.message === "string" &&
      typeof error.name === "string" &&
      (error.stack === undefined || typeof error.stack === "string"),
    false,
  );
}

function define(target: Error, key: string, value: unknown): void {
  Object.defineProperty(target, key, { value, enumerable: false, configurable: true, writable: true });
}
