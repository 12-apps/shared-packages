/**
 * What the machine under the screen answers for. A device's own answers are in
 * `device.native.ts`.
 */

/** Look for the connection again, for a host that passes no `onRetest`: load the page anew. */
export const defaultRetest: (() => void) | undefined = () => {
  if (typeof window !== "undefined") window.location.reload();
};

/** The browser writes a numbered list's numbers itself. */
export const LIST_WRITES_NUMBERS: boolean = true;
