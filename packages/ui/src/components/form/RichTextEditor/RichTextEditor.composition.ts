import type React from 'react';
import { useEffect, useRef } from 'react';

import { caretTextOffsetIn, placeCaretAtTextOffset } from './RichTextEditor.limit';
import { sanitize } from './RichTextEditor.sanitize';
import { cleanedCopyOf, dropStyles } from './RichTextEditor.unwrap';

// What the render-path effect skipped while the IME composed: the editor shown
// as the allow-list keeps it, the caret at the same text offset. The content
// state already holds this html, so no render would run that effect now.
const reconcile = (editor: HTMLElement) => {
  const clean = sanitize(editor.innerHTML);
  if (editor.innerHTML === clean) return;
  const caret = caretTextOffsetIn(editor);
  editor.innerHTML = clean;
  if (caret !== null) placeCaretAtTextOffset(editor, caret);
};

// In Chrome a composition's last `input` comes BEFORE `compositionend`, still
// composing, so the editor's composing flag stayed set and the render-path
// effect kept skipping until the next keystroke: whatever the composition left
// that the allow-list refuses stayed on screen. Its end clears the flag,
// accepts what the composition left and puts the screen right.
//
// It does not judge the limit again: a composing input past it was already
// refused (the restore ran, the limit message shows), and judging the restored
// text would clear that message in the same tick. And settling emits only a
// value that changed, as does the next input (Firefox's own after
// `compositionend`), so neither reaches the host twice.
export const useCompositionEnd = (
  editorRef: React.RefObject<HTMLDivElement | null>,
  composingRef: React.RefObject<boolean>,
  accept: (editor: HTMLElement, cleaned: HTMLElement, settling: boolean) => void,
) => {
  const acceptRef = useRef(accept);
  acceptRef.current = accept;
  useEffect(() => {
    const editor = editorRef.current;
    const onEnd = () => {
      if (!editor || !composingRef.current) return;
      composingRef.current = false;
      dropStyles(editor);
      acceptRef.current(editor, cleanedCopyOf(editor), true);
      reconcile(editor);
    };
    editor?.addEventListener('compositionend', onEnd);
    return () => editor?.removeEventListener('compositionend', onEnd);
  }, [editorRef, composingRef]);
};
