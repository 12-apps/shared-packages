import type React from 'react';
import { useCallback } from 'react';

import { textLengthIn } from './RichTextEditor.limit';
import { sanitize } from './RichTextEditor.sanitize';

// An html paste is the editor's own (FUT-6594). Left to the browser, it put
// tags the sanitiser drops (`b`, `i`, a `font`) into the live DOM: the
// render-path effect then rewrote the whole editor, sending the caret to the
// start and dropping the pasted bold from the screen while the value kept it;
// and a paste past `maxLength` with no plain text could only be put back by the
// restore, which rewrote the editor too. So the clipboard's html is sanitised
// first, measured against the limit, and inserted at the caret as the editor
// would render it, and nothing is left for the effect to rewrite.
//
// A paste with no html (plain text, a file) stays the browser's: `beforeinput`
// measures and refuses it (RichTextEditor.limit.ts).

// INVARIANT: `html` is already sanitised. A template's content is inert: its
// images are not fetched and no handler runs.
const fragmentOf = (html: string): DocumentFragment => {
  const template = document.createElement('template');
  template.innerHTML = html;
  return template.content;
};

// The caret's range in the editor, or a caret at its end when the selection is
// elsewhere.
const rangeIn = (editor: HTMLElement, selection: Selection): globalThis.Range => {
  if (selection.rangeCount > 0) {
    const range = selection.getRangeAt(0);
    if (editor.contains(range.commonAncestorContainer)) return range;
  }
  const range = document.createRange();
  range.selectNodeContents(editor);
  range.collapse(false);
  return range;
};

// Puts sanitised `html` in place of the selection and leaves the caret after
// it. The browser's own `insertHTML` keeps the paste on its undo stack and
// fires the `input` the editor handles; where it cannot run (no `execCommand`,
// or it refused), the html goes in by hand and the caller handles the change.
// Returns whether the browser did it.
const insertAtCaret = (editor: HTMLElement, html: string): boolean => {
  const selection = window.getSelection();
  if (!selection) return false;
  const range = rangeIn(editor, selection);
  selection.removeAllRanges();
  selection.addRange(range);
  if (typeof document.execCommand === 'function' && document.execCommand('insertHTML', false, html)) return true;

  range.deleteContents();
  const fragment = fragmentOf(html);
  const last = fragment.lastChild;
  range.insertNode(fragment);
  if (last) range.setStartAfter(last);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
  return false;
};

export const usePaste = ({
  editorRef,
  refusePaste,
  handleContentChange,
}: {
  editorRef: React.RefObject<HTMLDivElement | null>;
  refusePaste: (editor: HTMLElement, pastedLength: number) => boolean;
  handleContentChange: () => void;
}) =>
  useCallback(
    (event: React.ClipboardEvent<HTMLElement>) => {
      const editor = editorRef.current;
      // A read-only or disabled editor still takes focus, and Ctrl+V on it
      // still fires `paste`: it is not an edit.
      if (editor?.getAttribute('contenteditable') !== 'true') return;
      const html = event.clipboardData?.getData('text/html');
      if (!html) return;
      const clean = sanitize(html);
      // Nothing the editor keeps (a `script`, an empty fragment): the
      // browser's paste of the plain text, if any.
      if (!clean.trim()) return;

      event.preventDefault();
      if (refusePaste(editor, textLengthIn(fragmentOf(clean)))) return;
      if (!insertAtCaret(editor, clean)) handleContentChange();
    },
    [editorRef, refusePaste, handleContentChange],
  );
