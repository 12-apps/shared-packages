/**
 * Copying one record's value: whether it was just copied, and the press that
 * copies it. Drawn by `records.tsx`.
 */
import { useState } from 'react';

import { copyText } from '@12-apps/ui/utility/copyText';

import { canCopy } from './platform';

/**
 * `copied` holds for two seconds. Any copy that does not happen calls
 * `selectField` instead, at once when there is no clipboard to wait for; an
 * unexpected error still goes on to the host's own handler.
 */
export function useCopyValue(value: string, selectField: () => void): { copied: boolean; copyValue: () => Promise<void> } {
  const [copied, setCopied] = useState(false);
  const copyValue = async (): Promise<void> => {
    let done = false;
    try {
      done = canCopy() && (await copyText(value));
    } finally {
      if (!done) selectField();
    }
    if (!done) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return { copied, copyValue };
}
