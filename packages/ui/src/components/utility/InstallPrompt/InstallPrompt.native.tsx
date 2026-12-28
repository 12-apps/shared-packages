import type * as React from 'react';

import type { InstallPromptProps } from './InstallPrompt.types';
import type { InlineLevel } from '../../../platform/inline-level';

/**
 * InstallPrompt on React Native renders nothing, by design: an app running on
 * a device is already installed, so there is nothing to offer. The web draws
 * it only while the browser holds an install prompt, which a device never
 * does (NATIVE-NOTES.md). The props are the web's, so a shared screen passes
 * the same ones to either build.
 */
export function InstallPrompt(_props: InstallPromptProps): React.JSX.Element | null {
  return null;
}

InstallPrompt.displayName = 'InstallPrompt';

/** When the web draws it, it is a card of its own: a line. Here it draws nothing, so nothing is broken. */
(InstallPrompt as InlineLevel).inlineLevel = false;
