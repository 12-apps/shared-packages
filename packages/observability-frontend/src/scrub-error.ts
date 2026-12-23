/**
 * An error made safe to hand to a reporter this package does not own.
 *
 * On the web the Sentry SDK turns an error into an event first and `scrub` runs
 * on that event, so an error's own properties never leave. A host's reporter
 * gets the error OBJECT, and an HTTP client's error keeps the response body on
 * it, which is where a payer's name and tax id sit.
 *
 * The message and the stack are left alone, as on the web: redaction is by key.
 */
import { scrub } from "./scrub";

/** What every error owns: its text, never a payload. `name` is the error's class here, not a person's. */
const ERROR_TEXT = new Set(["message", "stack", "name"]);

/**
 * The value with its personal data redacted. An error that carries nothing but
 * its text comes back as the SAME object, so a reporter that recognises an
 * error it already sent still can; any other error comes back as a copy that
 * keeps its class, message and stack. The original is never changed.
 */
export function scrubReported(value: unknown, copies = new Map<Error, Error>()): unknown {
  if (!(value instanceof Error)) return scrub(value);

  const extras = Object.getOwnPropertyNames(value).filter((key) => !ERROR_TEXT.has(key));
  if (extras.length === 0) return value;

  const known = copies.get(value);
  if (known) return known;
  const copy = new Error(value.message);
  // Before the walk below, so an error that is its own cause ends.
  copies.set(value, copy);
  Object.setPrototypeOf(copy, Object.getPrototypeOf(value) as object);
  define(copy, "stack", value.stack, false);
  if (Object.hasOwn(value, "name")) define(copy, "name", value.name, false);

  const own = value as unknown as Record<string, unknown>;
  for (const key of extras) {
    define(copy, key, scrubOwn(key, own[key], copies), Object.prototype.propertyIsEnumerable.call(value, key));
  }
  return copy;
}

/** One own property. The errors an error holds stay errors: `scrub` would flatten them to objects with no stack. */
function scrubOwn(key: string, item: unknown, copies: Map<Error, Error>): unknown {
  if (key === "cause") return scrubReported(item, copies);
  if (key === "errors" && Array.isArray(item)) return item.map((one) => scrubReported(one, copies));
  return (scrub({ [key]: item }) as Record<string, unknown>)[key];
}

function define(target: Error, key: string, value: unknown, enumerable: boolean): void {
  Object.defineProperty(target, key, { value, enumerable, configurable: true, writable: true });
}
