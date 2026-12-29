/** Puts `text` on the clipboard: `true` once copied, `false` when the clipboard refuses. Any other error is thrown. */
export type CopyText = (text: string) => Promise<boolean>;

interface BrowserClipboard {
  writeText?: (text: string) => Promise<void>;
}

/** The browser's clipboard, where there is one: an insecure page and a device have none. */
export const browserClipboard = (): BrowserClipboard | undefined =>
  (globalThis as { navigator?: { clipboard?: BrowserClipboard } }).navigator?.clipboard;

/** The browser's refusal (no permission, or no user gesture): the only failure a copy expects. */
const isRefusal = (error: unknown): boolean =>
  typeof DOMException !== 'undefined' &&
  error instanceof DOMException &&
  (error.name === 'NotAllowedError' || error.name === 'SecurityError');

/** Runs one write: its answer, `false` when the browser refuses it, and any other error to the caller. */
export async function answerWrite(write: () => Promise<boolean>): Promise<boolean> {
  try {
    return await write();
  } catch (error) {
    if (isRefusal(error)) return false;
    throw error;
  }
}
