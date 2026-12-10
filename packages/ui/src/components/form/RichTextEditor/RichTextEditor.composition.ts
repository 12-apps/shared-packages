import type React from 'react';
import { useEffect, useRef } from 'react';

import { caretTextOffsetIn, placeCaretAtTextOffset } from './RichTextEditor.limit';
import { sanitize } from './RichTextEditor.sanitize';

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
// handles the input the composition deferred and puts the screen right. Where `input` follows
// `compositionend` (Firefox), that input is handled again, to the same value.
export const useCompositionEnd = (
  editorRef: React.RefObject<HTMLDivElement | null>,
  composingRef: React.RefObject<boolean>,
  handleContentChange: () => void,
) => {
  const changeRef = useRef(handleContentChange);
  changeRef.current = handleContentChange;
  useEffect(() => {
    const editor = editorRef.current;
    const onEnd = () => {
      if (!editor || !composingRef.current) return;
      composingRef.current = false;
      changeRef.current();
      reconcile(editor);
    };
    editor?.addEventListener('compositionend', onEnd);
    return () => editor?.removeEventListener('compositionend', onEnd);
  }, [editorRef, composingRef]);
};
