/**
 * How `reportError` sends a caught, unexpected error (FUT-6487).
 */
import { scrub } from "./scrub";
import type { Sdk } from "./sdk";

/** At `error` level, with the caller's detail scrubbed and attached as data, never interpolated. */
export function sendError(client: Sdk, error: unknown, detail?: Record<string, unknown>): void {
  client.withScope((scope) => {
    scope.setLevel("error");
    if (detail) scope.setContext("detail", scrub(detail) as Record<string, unknown>);
    // A thrown string or object has no stack worth an exception event.
    if (error instanceof Error) client.captureException(error);
    else client.captureMessage(describeValue(error));
  });
}

function describeValue(value: unknown): string {
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(scrub(value)) ?? String(value);
  } catch {
    return String(value);
  }
}
