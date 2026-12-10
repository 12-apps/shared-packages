import type { RichTextEditorLabels } from '../../../copy/labels';
import { EN_US_UI_LABELS } from '../../../en-US.labels';
import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { CARET_PLACEHOLDER } from './RichTextEditor.nodes';
import { cleanedCopyOf } from './RichTextEditor.unwrap';

// `maxLength` is a promise to the person as much as to the host: an input that
// would take the text past it is refused whole (a paste is never cut), the
// caret stays where it was, and the counter row says why (FUT-6540).
//
// Refusing happens in `beforeinput`, before the browser touches the DOM, so the
// browser's undo history is never disturbed. An input that cannot be cancelled
// or measured there (an IME composition, a spelling replacement) is put back
// after the fact by the editor's restore, and the caret goes back to the text
// offset it had before the input.
//
// Only a LENGTHENING input is refused. A `value` that is already over the limit
// can still be shortened one character at a time, and formatted.

// `limitReached` is optional in a host's pack: the en-US words answer for it.
export const limitWordsOf = (labels: RichTextEditorLabels): string =>
  labels.limitReached ?? EN_US_UI_LABELS.richTextEditor.limitReached ?? '';

// The characters a person wrote under `root`, caret placeholders not counted.
export const textLengthIn = (root: Node): number =>
  (root.textContent ?? '').replaceAll(CARET_PLACEHOLDER, '').length;

const plainLength = (text: string): number => text.replaceAll(CARET_PLACEHOLDER, '').length;

// A pasted or dropped line break becomes a `<p>` or a `<br>`, an element and
// not text, so it is not counted: the measure matches `textLengthIn`.
const LINE_BREAKS = /\r\n|\r|\n/g;
const withoutLineBreaks = (text: string): string => text.replace(LINE_BREAKS, '');

// The text an input will insert, when `beforeinput` can know it. A new
// paragraph or line adds an element, not text. Anything else is undefined:
// the after-the-fact restore judges it.
const insertedTextOf = (event: InputEvent): string | undefined => {
  switch (event.inputType) {
    case 'insertText':
      return event.data ?? undefined;
    case 'insertFromPaste':
    case 'insertFromDrop': {
      // An html paste never comes here: the editor inserts it itself
      // (RichTextEditor.paste.ts). A drop with no plain text cannot be measured.
      const plain = event.dataTransfer?.getData('text/plain');
      return plain ? withoutLineBreaks(plain) : undefined;
    }
    case 'insertParagraph':
    case 'insertLineBreak':
      return '';
    default:
      return undefined;
  }
};

// The length of the text the input replaces: the editor's own selection.
const selectedLengthIn = (editor: HTMLElement): number => {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return 0;
  const range = selection.getRangeAt(0);
  return editor.contains(range.commonAncestorContainer) ? plainLength(range.toString()) : 0;
};

const textNodesIn = (editor: HTMLElement): Text[] => {
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) nodes.push(node as Text);
  return nodes;
};

// The caret's place as a count of the editor's text characters before it, or
// null when the caret is not in the editor.
export const caretTextOffsetIn = (editor: HTMLElement): number | null => {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return null;
  const caret = selection.getRangeAt(0);
  if (!editor.contains(caret.startContainer)) return null;
  const before = document.createRange();
  before.selectNodeContents(editor);
  before.setEnd(caret.startContainer, caret.startOffset);
  return before.toString().length;
};

// Puts a collapsed caret `offset` text characters into the editor, or at its
// end when the text is shorter.
export const placeCaretAtTextOffset = (editor: HTMLElement, offset: number) => {
  const selection = window.getSelection();
  if (!selection) return;
  const range = document.createRange();
  let left = offset;
  const nodes = textNodesIn(editor);
  const target = nodes.find((node) => {
    if (left <= node.length) return true;
    left -= node.length;
    return false;
  });
  if (target) range.setStart(target, left);
  else range.selectNodeContents(editor);
  range.collapse(Boolean(target));
  selection.removeAllRanges();
  selection.addRange(range);
};

// Whether a cancellable `beforeinput` would take the text past `maxLength`.
const lengthensPastLimit = (editor: HTMLElement, event: InputEvent, maxLength: number): boolean => {
  if (!event.cancelable || event.isComposing) return false;
  const inserted = insertedTextOf(event);
  if (inserted === undefined) return false;
  const added = plainLength(inserted) - selectedLengthIn(editor);
  return added > 0 && textLengthIn(cleanedCopyOf(editor)) + added > maxLength;
};

export interface InputLimit {
  /** True from a refused input until the next accepted one. */
  limitReached: boolean;
  /**
   * Called after an input changed the DOM. Refuses it when it took the text
   * past the limit AND lengthened it: `restore` puts the last accepted content
   * back and the caret returns to where it was. Returns whether it refused.
   */
  refuseAfterInput: (editor: HTMLElement, length: number, previousLength: () => number, restore: () => void) => boolean;
  /**
   * Called before the editor inserts a paste of `pastedLength` characters
   * itself (RichTextEditor.paste.ts). Refuses it when it would lengthen the
   * text past the limit: nothing is written, so nothing moves. Returns whether
   * it refused.
   */
  refusePaste: (editor: HTMLElement, pastedLength: number) => boolean;
}

export const useInputLimit = (
  editorRef: React.RefObject<HTMLDivElement | null>,
  maxLength: number | undefined,
): InputLimit => {
  const [limitReached, setLimitReached] = useState(false);
  // A refusal was against the old limit: a new one starts unsaid. Set during
  // render, as React advises for state derived from a prop.
  const [limitOfRefusal, setLimitOfRefusal] = useState(maxLength);
  if (limitOfRefusal !== maxLength) {
    setLimitOfRefusal(maxLength);
    setLimitReached(false);
  }
  // The caret's text offset when the pending input began, for the restore.
  const caretBeforeRef = useRef<number | null>(null);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor || !maxLength) return undefined;
    let staleTimer: number | undefined;
    const onBeforeInput = (event: Event) => {
      const input = event as InputEvent;
      if (lengthensPastLimit(editor, input, maxLength)) {
        input.preventDefault();
        caretBeforeRef.current = null;
        // Already true during a burst: React renders nothing, so the live
        // region is not set again.
        setLimitReached(true);
        return;
      }
      caretBeforeRef.current = caretTextOffsetIn(editor);
      // The offset belongs to this input alone. The browser fires its `input`
      // in the same task, where `refuseAfterInput` takes it; a `beforeinput`
      // that brought no input (Backspace at the start) must not leave it for
      // a later input with none of its own (an `execCommand`).
      window.clearTimeout(staleTimer);
      staleTimer = window.setTimeout(() => {
        caretBeforeRef.current = null;
      });
    };
    editor.addEventListener('beforeinput', onBeforeInput);
    return () => {
      window.clearTimeout(staleTimer);
      editor.removeEventListener('beforeinput', onBeforeInput);
    };
  }, [editorRef, maxLength]);

  const refuseAfterInput = useCallback<InputLimit['refuseAfterInput']>(
    (editor, length, previousLength, restore) => {
      const caretBefore = caretBeforeRef.current;
      caretBeforeRef.current = null;
      const previous = maxLength && length > maxLength ? previousLength() : length;
      if (length <= previous) {
        setLimitReached(false);
        return false;
      }
      // With no `beforeinput` to read it from, the caret sat where it is now,
      // less what the input added.
      const caret = caretBefore ?? Math.max(0, (caretTextOffsetIn(editor) ?? 0) - (length - previous));
      restore();
      placeCaretAtTextOffset(editor, caret);
      setLimitReached(true);
      return true;
    },
    [maxLength],
  );

  const refusePaste = useCallback<InputLimit['refusePaste']>(
    (editor, pastedLength) => {
      const added = pastedLength - selectedLengthIn(editor);
      if (!maxLength || added <= 0 || textLengthIn(cleanedCopyOf(editor)) + added <= maxLength) return false;
      setLimitReached(true);
      return true;
    },
    [maxLength],
  );

  return { limitReached, refuseAfterInput, refusePaste };
};
