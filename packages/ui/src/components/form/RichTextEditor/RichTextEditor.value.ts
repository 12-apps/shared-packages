import { useCallback, useRef } from 'react';

import { isBlankContent, stripCaretPlaceholders } from './RichTextEditor.placeholders';
import { sanitize } from './RichTextEditor.sanitize';
import { cleanedCopyOf } from './RichTextEditor.unwrap';

// The value the host receives for a cleaned copy of the editor: `''` for a
// blank body, else the copy through the same sanitiser the screen uses, so a
// tag or attribute the allow-list refuses never reaches the host (FUT-6585).
export const valueOf = (cleaned: HTMLElement): string =>
  isBlankContent(cleaned) ? '' : stripCaretPlaceholders(sanitize(cleaned.innerHTML));

// The value the editor's last accepted html stands for. It is sanitised before
// it is parsed, into a document of its own, so nothing in it fetches or runs.
export const valueOfContent = (content: string): string => {
  const { body } = document.implementation.createHTMLDocument('');
  body.innerHTML = sanitize(content);
  return valueOf(cleanedCopyOf(body));
};

// What the editor accepted: `content` mirrors the live DOM, so the render-path
// effect finds nothing to rewrite. A composition's end, and the input Firefox
// fires after it, reach the host only as a changed value: the composing inputs
// emitted it already. They compare with the value last emitted, not one
// re-derived from `content`: a composing input keeps a style the value drops,
// and deriving turned a bold span into `strong`, a difference that was not
// there. Nothing is emitted at mount.
export const useSettledAccept = (
  content: string,
  setContent: (html: string) => void,
  onChange: ((value: string) => void) | undefined,
) => {
  const settledRef = useRef(false);
  const lastEmittedRef = useRef<string | null>(null);
  const lastValue = useCallback(() => lastEmittedRef.current ?? valueOfContent(content), [content]);
  const accept = useCallback(
    (editor: HTMLElement, cleaned: HTMLElement, settling = false) => {
      const onlyIfChanged = settling || settledRef.current;
      settledRef.current = settling;
      setContent(editor.innerHTML);
      const next = valueOf(cleaned);
      if (onlyIfChanged && next === lastValue()) return;
      lastEmittedRef.current = next;
      onChange?.(next);
    },
    [onChange, lastValue, setContent],
  );
  return { settledRef, lastValue, accept };
};
