import { Clipboard } from 'react-native';

import { answerWrite, browserClipboard, type CopyText } from './copyText.base';

export type { CopyText } from './copyText.base';

/**
 * Copies `text`: `true` once copied, `false` when the clipboard refuses. Any
 * other error is thrown to the caller.
 *
 * The browser's clipboard where there is one (react-native-web), else the
 * device's. React Native's own `Clipboard` is deprecated in favour of a
 * community module this package does not depend on; it is read only here, on a
 * press, so its deprecation warning never fires on render.
 */
export const copyText: CopyText = (text) =>
  answerWrite(async () => {
    const clipboard = browserClipboard();
    if (clipboard?.writeText) {
      await clipboard.writeText(text);
      return true;
    }
    // A device answers nothing; react-native-web answers `false` when its copy command fails.
    const answer: unknown = Clipboard.setString(text);
    return answer !== false;
  });
