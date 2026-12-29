import { answerWrite, browserClipboard, type CopyText } from './copyText.base';

export type { CopyText } from './copyText.base';

/**
 * Copies `text`: `true` once copied, `false` when the browser refuses or the
 * page has no clipboard (an address that is not secure). Any other error is
 * thrown to the caller. Call it from a press: a browser refuses it elsewhere.
 */
export const copyText: CopyText = (text) =>
  answerWrite(async () => {
    const clipboard = browserClipboard();
    if (!clipboard?.writeText) return false;
    await clipboard.writeText(text);
    return true;
  });
