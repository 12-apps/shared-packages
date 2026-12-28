import * as React from 'react';

import type { BreakAfterProps } from './BreakAfter.types.native';
import type { InlineLevel } from '../../../platform/inline-level';

/**
 * The web's `BreakAfter` on a device: the text and nothing else. React Native
 * has no `<wbr>`; a zero-width space would do its work, but it would be in what
 * is copied, so the platform wraps the text its own way (NATIVE-NOTES.md).
 */
export function BreakAfter({ text }: BreakAfterProps): React.JSX.Element {
  return <>{text}</>;
}

// It draws words with no box round them.
(BreakAfter as InlineLevel).inlineLevel = true;
