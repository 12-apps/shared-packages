import DOMPurify from 'dompurify';
import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { CARET_PLACEHOLDER, stripCaretPlaceholders } from './RichTextEditor.dom';
import { applyFormatToRange } from './RichTextEditor.format';

// Deliberately narrow: anything not listed is stripped, and no data-* attributes
// survive, so pasted markup cannot smuggle in behaviour.
const SANITIZE_CONFIG = {
  ALLOWED_TAGS: [
    'p', 'br', 'strong', 'em', 'u', 's', 'a', 'img', 'ul', 'ol', 'li',
    'blockquote', 'pre', 'code', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'span', 'div',
  ],
  ALLOWED_ATTR: ['href', 'src', 'alt', 'target', 'rel', 'style', 'class'],
  ALLOW_DATA_ATTR: false,
  KEEP_CONTENT: true,
};

const SHORTCUT_FORMATS: Record<string, string> = { b: 'bold', i: 'italic' };

// The one way editor html reaches the DOM. Both writes (the render-path effect
// and the over-limit restore) use it, so they cannot drift to different configs.
const sanitize = (html: string): string => DOMPurify.sanitize(html, SANITIZE_CONFIG);

// INVARIANT: only ever pass SANITISED html here. Assigning innerHTML to a
// detached element still fetches `<img src>` and fires its `onerror`, so raw
// markup would execute. Its one caller passes `sanitizedContent`.
const textLengthOf = (html: string): number => {
  const probe = document.createElement('div');
  probe.innerHTML = html;
  return (probe.textContent ?? '').replaceAll(CARET_PLACEHOLDER, '').length;
};

// The editable content and the limit that guards it.
const useEditorContent = ({
  editorRef,
  value,
  onChange,
  maxLength,
}: {
  editorRef: React.RefObject<HTMLDivElement | null>;
  value?: string;
  onChange?: (value: string) => void;
  maxLength?: number;
}) => {
  // `content` holds UNSANITISED html: the caller's raw `value` (read once, at
  // mount) until the first accepted input, and the editor's raw live innerHTML
  // after it. Every write of it to the DOM must go through `sanitize` below.
  // INVARIANT: if syncing a later `value` is ever added, the new value reaches
  // the DOM through the same sanitiser, never by a direct innerHTML write.
  const [content, setContent] = useState(value ?? '');

  const handleContentChange = useCallback(() => {
    if (!editorRef.current) return;

    const newContent = editorRef.current.innerHTML;

    // Over the limit, put the last accepted content back rather than truncating
    // mid-markup. `content` may be the caller's raw `value`, so the restore is
    // sanitised exactly as the render path is: writing it raw ran an `onerror`
    // handler carried in `value` (FUT-2685).
    if (maxLength && textLengthOf(newContent) > maxLength) {
      editorRef.current.innerHTML = sanitize(content);
      return;
    }

    // Emitting the live DOM is safe only because nothing but `sanitize()` ever
    // writes it: the editor renders empty and the effect below fills it. Give
    // the first render its own markup and this must emit `sanitize(newContent)`.
    setContent(newContent);
    onChange?.(stripCaretPlaceholders(newContent));
  }, [maxLength, onChange, content, editorRef]);

  return { content, handleContentChange };
};

const useFocusState = ({ onFocus, onBlur }: { onFocus?: () => void; onBlur?: () => void }) => {
  const [isFocused, setIsFocused] = useState(false);

  const handleFocus = useCallback(() => {
    setIsFocused(true);
    onFocus?.();
  }, [onFocus]);

  const handleBlur = useCallback(() => {
    setIsFocused(false);
    onBlur?.();
  }, [onBlur]);

  return { isFocused, handleFocus, handleBlur };
};

// The range the editor's own selection holds, or null when the caret is
// somewhere else (or nowhere).
const selectionRangeIn = (editor: HTMLElement): globalThis.Range | null => {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return null;

  const range = selection.getRangeAt(0);
  return editor.contains(range.commonAncestorContainer) ? range : null;
};

// Focusing can reset the selection (jsdom does, and a browser does when the
// editor was not the active element): put the caret back where the format left
// it, so the next keystroke lands in the new element.
const focusKeepingCaret = (editor: HTMLElement) => {
  const selection = window.getSelection();
  const caret = selection?.rangeCount ? selection.getRangeAt(0).cloneRange() : null;

  editor.focus();
  if (!selection || !caret) return;
  selection.removeAllRanges();
  selection.addRange(caret);
};

// The toolbar's formats, and the keyboard shortcuts that stand for two of them.
const useFormatCommands = ({
  editorRef,
  disabled,
  readOnly,
  handleContentChange,
}: {
  editorRef: React.RefObject<HTMLDivElement | null>;
  disabled?: boolean;
  readOnly?: boolean;
  handleContentChange: () => void;
}) => {
  const applyFormat = useCallback(
    (formatType: string, formatValue?: string) => {
      const editor = editorRef.current;
      if (disabled || readOnly || !editor) return;

      // Nothing selected in the editor: give it focus so the next keystroke lands.
      const range = selectionRangeIn(editor);
      if (!range) {
        editor.focus();
        return;
      }

      applyFormatToRange({ formatType, value: formatValue, range, editor });
      handleContentChange();
      focusKeepingCaret(editor);
    },
    [disabled, readOnly, editorRef, handleContentChange],
  );

  // Ctrl/Cmd+B and +I are the toolbar's own bold and italic. The browser's
  // would insert `b` and `i`, which the sanitiser strips, rewriting the content
  // and sending the caret to the start.
  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLElement>) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;

      const formatType = SHORTCUT_FORMATS[event.key.toLowerCase()];
      if (!formatType) return;

      event.preventDefault();
      applyFormat(formatType);
    },
    [applyFormat],
  );

  return { applyFormat, handleKeyDown };
};

export const useRichTextEditor = ({
  value,
  onChange,
  onFocus,
  onBlur,
  disabled,
  readOnly,
  maxLength,
}: {
  value?: string;
  onChange?: (value: string) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  disabled?: boolean;
  readOnly?: boolean;
  maxLength?: number;
}) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const { content, handleContentChange } = useEditorContent({
    editorRef,
    value,
    onChange,
    maxLength,
  });
  const { isFocused, handleFocus, handleBlur } = useFocusState({ onFocus, onBlur });
  const { applyFormat, handleKeyDown } = useFormatCommands({
    editorRef,
    disabled,
    readOnly,
    handleContentChange,
  });

  const sanitizedContent = sanitize(content);

  // Reflect the sanitized result back when it differs from what is on screen.
  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML !== sanitizedContent) {
      editorRef.current.innerHTML = sanitizedContent;
    }
  }, [sanitizedContent]);

  return {
    editorRef,
    isFocused,
    characterCount: textLengthOf(sanitizedContent),
    handleContentChange,
    handleFocus,
    handleBlur,
    handleKeyDown,
    applyFormat,
  };
};
