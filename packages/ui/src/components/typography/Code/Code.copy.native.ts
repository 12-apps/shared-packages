import { Clipboard } from 'react-native';

interface WebClipboard {
  writeText?: (text: string) => Promise<void>;
}

/**
 * The browser's clipboard where there is one (react-native-web), else the
 * device's. React Native's own `Clipboard` is deprecated in favour of a
 * community module this package does not depend on; it is read only here, on a
 * press, so its deprecation warning never fires on render.
 */
async function writeClipboard(text: string): Promise<void> {
  const web = (globalThis as { navigator?: { clipboard?: WebClipboard } }).navigator?.clipboard;
  if (web?.writeText) {
    await web.writeText(text);
    return;
  }
  Clipboard.setString(text);
}

/** The browser's refusal (no permission, or no user gesture): the only failure a copy expects. */
const isClipboardRefusal = (error: unknown): boolean =>
  typeof DOMException !== 'undefined' &&
  error instanceof DOMException &&
  (error.name === 'NotAllowedError' || error.name === 'SecurityError');

/**
 * Copies `text`: `true` once copied, `false` when the clipboard refuses, as
 * the web stays silent then. Any other error is thrown: the package has no
 * logger, so it reaches the host's unhandled-rejection handler (NATIVE.md).
 */
export async function copyCode(text: string): Promise<boolean> {
  try {
    await writeClipboard(text);
    return true;
  } catch (error) {
    if (isClipboardRefusal(error)) return false;
    throw error;
  }
}
