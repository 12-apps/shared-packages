import { openAddress } from "./device";

/** Schemes that run a script or read the machine: an address of one opens nothing. */
const NEVER_OPENED = new Set(["javascript:", "data:", "file:"]);

/**
 * Open a page of the assistant's own: a web address, or an app's own scheme
 * (`cursor://…`).
 *
 * Browsers ignore control characters and spaces inside an address
 * (`java\tscript:`), so they are dropped before its scheme is read.
 */
export function openPage(url: string): void {
  const compact = [...url].filter((char) => char.charCodeAt(0) > 0x20 && char.charCodeAt(0) !== 0x7f).join("");
  const scheme = /^[a-z][a-z0-9+.-]*:/i.exec(compact)?.[0].toLowerCase();
  if (scheme === undefined || !NEVER_OPENED.has(scheme)) openAddress(url);
}
