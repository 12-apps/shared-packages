import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  dropPlaceholderAtCaret,
  dropSpentPlaceholders,
  isEmptyContent,
  skipPlaceholdersAtCaret,
  stepLeftOverPlaceholder,
} from './RichTextEditor.placeholders';
import { activeFormatsAt } from './RichTextEditor.selection-formats';
import { applyFormatToRange, isSelectionFormat } from './RichTextEditor.format';
import { useFocusState } from './RichTextEditor.focus';
import { textLengthIn, useInputLimit } from './RichTextEditor.limit';
import { usePaste } from './RichTextEditor.paste';
import { useCompositionEnd } from './RichTextEditor.composition';
import { valueOf, valueOfContent } from './RichTextEditor.value';
import { type FormatHistory, createFormatHistory } from './RichTextEditor.history';
import type { ToolbarConfig } from './RichTextEditor.types';
import { sanitize } from './RichTextEditor.sanitize';
import { cleanedCopyOf, stripStylesAfterInput } from './RichTextEditor.unwrap';

type ShortcutFormat = 'bold' | 'italic' | 'underline';

const SHORTCUT_FORMATS: Record<string, ShortcutFormat> = { b: 'bold', i: 'italic', u: 'underline' };
// The physical keys, for a layout whose letters are not Latin (Cyrillic, Greek).
const SHORTCUT_CODES: Record<string, ShortcutFormat> = { KeyB: 'bold', KeyI: 'italic', KeyU: 'underline' };

// The keys that move the caret or delete around it: each acts on what the
// person sees, so the invisible caret placeholder is dropped first.
const PLACEHOLDER_SPENDING_KEYS = new Set([
  'Backspace',
  'Delete',
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Home',
  'End',
  'PageUp',
  'PageDown',
]);

// The keys that act on the character beside the caret, and which side it is on.
const FORWARD_BY_KEY: Record<string, boolean> = {
  ArrowLeft: false,
  Backspace: false,
  ArrowRight: true,
  Delete: true,
};

// The format a Ctrl/Cmd shortcut stands for, if any. A Latin letter is read by
// what it types, so Dvorak's B is still bold; any other letter by its key's
// place, so Ctrl+И on a Russian layout is Ctrl+B, as the browser's own is.
const shortcutFormatOf = (event: React.KeyboardEvent<HTMLElement>): ShortcutFormat | undefined => {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return undefined;
  const key = event.key.toLowerCase();
  return /^[a-z]$/.test(key) ? SHORTCUT_FORMATS[key] : SHORTCUT_CODES[event.code];
};

// Before the browser acts on a key that moves or deletes: a format switched on
// and never used is dropped, and the caret is moved across a placeholder left
// in front of typed text. Neither touches what was typed, so undo stays whole.
const spendPlaceholdersBeforeKey = (editor: HTMLElement, event: React.KeyboardEvent<HTMLElement>) => {
  dropPlaceholderAtCaret(editor);
  dropSpentPlaceholders(editor);
  const plainArrowLeft =
    event.key === 'ArrowLeft' && !event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey;
  if (plainArrowLeft && stepLeftOverPlaceholder(editor)) {
    event.preventDefault();
    return;
  }
  const forward = FORWARD_BY_KEY[event.key];
  if (forward !== undefined) skipPlaceholdersAtCaret(editor, forward);
};

// INVARIANT: only ever pass SANITISED html here. Assigning innerHTML to a
// detached element still fetches `<img src>` and fires its `onerror`, so raw
// markup would execute. Its one caller passes `sanitizedContent`.
const textLengthOf = (html: string): number => {
  const probe = document.createElement('div');
  probe.innerHTML = html;
  return textLengthIn(probe);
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
  const { limitReached, refuseAfterInput, refusePaste } = useInputLimit(editorRef, maxLength);
  // Whether the last input came from an IME composing: the DOM may then keep a
  // style the sanitiser drops, and rewriting it would end the composition.
  const composingRef = useRef(false);

  // `content` mirrors the live DOM, so the render-path effect finds nothing to
  // rewrite. A composition's end, and the input Firefox fires after it, reach
  // the host only as a changed value: the composing inputs emitted it already.
  const settledRef = useRef(false);
  const accept = useCallback((editor: HTMLElement, cleaned: HTMLElement, settling = false) => {
    const onlyIfChanged = settling || settledRef.current;
    settledRef.current = settling;
    setContent(editor.innerHTML);
    const next = valueOf(cleaned);
    if (!onlyIfChanged || next !== valueOfContent(content)) onChange?.(next);
  }, [onChange, content]);

  const handleContentChange = useCallback((event?: { nativeEvent?: Event }) => {
    const editor = editorRef.current;
    if (!editor) return;
    composingRef.current = (event?.nativeEvent as InputEvent | undefined)?.isComposing === true;

    // A style the browser copied in (a merge, a paste) goes in place; the
    // value and the limit read a copy with the bare span unwrapped.
    stripStylesAfterInput(editor, event?.nativeEvent);
    const cleaned = cleanedCopyOf(editor);

    // An input `beforeinput` could not refuse that lengthened the text past the
    // limit: put the last accepted content back rather than truncating
    // mid-markup (RichTextEditor.limit.ts). `content` may be the caller's raw
    // `value`, so the restore is sanitised exactly as the render path is:
    // writing it raw ran an `onerror` handler carried in `value` (FUT-2685).
    const restore = () => {
      editor.innerHTML = sanitize(content);
    };
    // Firefox's input after `compositionend` that changed nothing is not judged:
    // that would clear a refusal the composition made (RichTextEditor.composition.ts).
    if (settledRef.current && valueOf(cleaned) === valueOfContent(content)) return;
    if (refuseAfterInput(editor, textLengthIn(cleaned), () => textLengthOf(sanitize(content)), restore)) return;

    accept(editor, cleaned);
  }, [refuseAfterInput, accept, content, editorRef]);

  useCompositionEnd(editorRef, composingRef, accept);
  const handlePaste = usePaste({ editorRef, refusePaste, handleContentChange });

  return { content, handleContentChange, handlePaste, limitReached, composingRef };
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
// it, so the next keystroke lands in the new element. Anchor and focus keep
// their ends, so a selection made backwards still grows with Shift+Left.
const focusKeepingCaret = (editor: HTMLElement) => {
  const selection = window.getSelection();
  const { anchorNode, anchorOffset, focusNode, focusOffset } = selection ?? {};

  editor.focus();
  if (!selection || !anchorNode || !focusNode) return;
  selection.setBaseAndExtent(anchorNode, anchorOffset ?? 0, focusNode, focusOffset ?? 0);
};

// The toolbar's formats, and the keyboard shortcuts that stand for two of them.
const useFormatCommands = ({
  editorRef,
  disabled,
  readOnly,
  handleContentChange,
  refreshActive,
  historyRef,
  toolbarConfig,
}: {
  editorRef: React.RefObject<HTMLDivElement | null>;
  disabled?: boolean;
  readOnly?: boolean;
  handleContentChange: () => void;
  refreshActive: () => void;
  historyRef: React.RefObject<FormatHistory | null>;
  toolbarConfig?: ToolbarConfig;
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

      const format = (target: globalThis.Range) =>
        applyFormatToRange({ formatType, value: formatValue, range: target, editor });
      const history = historyRef.current;
      if (history && isSelectionFormat(formatType, range)) history.apply(range, format);
      else format(range);
      handleContentChange();
      focusKeepingCaret(editor);
      refreshActive();
    },
    [disabled, readOnly, editorRef, handleContentChange, refreshActive, historyRef],
  );

  // Ctrl/Cmd+B, +I and +U are the toolbar's own bold, italic and underline.
  // The browser's would insert `b` and `i`, which the sanitiser strips,
  // rewriting the content and sending the caret to the start, and a `u` that
  // skips the format history. A format the host turned off in the toolbar is
  // not given from the keyboard either (FUT-6539).
  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLElement>) => {
      // An IME owns the keys while it composes.
      if (event.nativeEvent.isComposing) return;

      if (PLACEHOLDER_SPENDING_KEYS.has(event.key)) {
        if (editorRef.current && !readOnly && !disabled) spendPlaceholdersBeforeKey(editorRef.current, event);
        return;
      }

      const formatType = shortcutFormatOf(event);
      if (!formatType) return;

      event.preventDefault();
      if (toolbarConfig?.[formatType] === false) return;
      applyFormat(formatType);
    },
    [applyFormat, editorRef, readOnly, disabled, toolbarConfig],
  );

  return { applyFormat, handleKeyDown };
};

// Which toolbar buttons are on where the caret or selection is. Read on every
// selection change inside the editor, and kept as a string so a change that
// switches nothing renders nothing.
const useActiveFormats = (editorRef: React.RefObject<HTMLDivElement | null>) => {
  const [key, setKey] = useState('');

  const refreshActive = useCallback(() => {
    const editor = editorRef.current;
    const selection = window.getSelection();
    if (!editor || !selection || selection.rangeCount === 0) return;
    if (!editor.contains(selection.anchorNode)) return;

    setKey([...activeFormatsAt(selection.getRangeAt(0), editor)].sort().join(','));
  }, [editorRef]);

  const activeFormats = useMemo(() => new Set(key ? key.split(',') : []), [key]);
  return { activeFormats, refreshActive };
};

// The caret placeholder is spent once the caret leaves it. Not while an IME is
// composing: rewriting the text under it would end the composition. Nor in an
// editor that cannot be edited.
const useSpentPlaceholders = (
  editorRef: React.RefObject<HTMLDivElement | null>,
  refreshActive: () => void,
  locked: boolean,
) => {
  useEffect(() => {
    let composing = false;
    const editor = editorRef.current;
    const onStart = () => {
      composing = true;
    };
    // The cleanup an input skipped while the IME composed (FUT-6581).
    const onEnd = () => {
      composing = false;
      if (!editor || locked) return;
      dropSpentPlaceholders(editor);
      stripStylesAfterInput(editor);
    };
    const onSelectionChange = () => {
      if (!composing && !locked && editor) dropSpentPlaceholders(editor);
      refreshActive();
    };

    editor?.addEventListener('compositionstart', onStart);
    editor?.addEventListener('compositionend', onEnd);
    document.addEventListener('selectionchange', onSelectionChange);
    return () => {
      editor?.removeEventListener('compositionstart', onStart);
      editor?.removeEventListener('compositionend', onEnd);
      document.removeEventListener('selectionchange', onSelectionChange);
    };
  }, [editorRef, refreshActive, locked]);
};

// The undo history of the formats applied to a selection (RichTextEditor.history.ts).
const useFormatHistory = (
  editorRef: React.RefObject<HTMLDivElement | null>,
  markerRef: React.RefObject<HTMLDivElement | null>,
  handleContentChange: () => void,
  refreshActive: () => void,
) => {
  const historyRef = useRef<FormatHistory | null>(null);
  const changedRef = useRef(handleContentChange);
  changedRef.current = handleContentChange;

  useEffect(() => {
    const editor = editorRef.current;
    const marker = markerRef.current;
    if (!editor || !marker) return undefined;
    const history = createFormatHistory(editor, marker, () => {
      changedRef.current();
      refreshActive();
    });
    historyRef.current = history;
    return () => {
      history.dispose();
      historyRef.current = null;
    };
  }, [editorRef, markerRef, refreshActive]);

  return historyRef;
};

export const useRichTextEditor = ({
  value,
  onChange,
  onFocus,
  onBlur,
  disabled,
  readOnly,
  maxLength,
  toolbarConfig,
}: {
  value?: string;
  onChange?: (value: string) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  disabled?: boolean;
  readOnly?: boolean;
  maxLength?: number;
  toolbarConfig?: ToolbarConfig;
}) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const markerRef = useRef<HTMLDivElement>(null);
  const { content, handleContentChange, handlePaste, limitReached, composingRef } = useEditorContent({
    editorRef,
    value,
    onChange,
    maxLength,
  });
  const { isFocused, handleFocus, handleBlur } = useFocusState({ onFocus, onBlur, markerRef });
  const { activeFormats, refreshActive } = useActiveFormats(editorRef);
  const historyRef = useFormatHistory(editorRef, markerRef, handleContentChange, refreshActive);
  const { applyFormat, handleKeyDown } = useFormatCommands({
    editorRef,
    disabled,
    readOnly,
    handleContentChange,
    refreshActive,
    historyRef,
    toolbarConfig,
  });

  const sanitizedContent = sanitize(content);

  useSpentPlaceholders(editorRef, refreshActive, Boolean(readOnly || disabled));

  // Reflect the sanitized result back when it differs from what is on screen,
  // but not under a composing IME: its end strips the styles in place.
  useEffect(() => {
    const editor = editorRef.current;
    if (editor && !composingRef.current && editor.innerHTML !== sanitizedContent) {
      editor.innerHTML = sanitizedContent;
    }
  }, [sanitizedContent, composingRef]);

  return {
    editorRef,
    markerRef,
    isFocused,
    characterCount: textLengthOf(sanitizedContent),
    limitReached,
    activeFormats,
    isEmpty: isEmptyContent(content),
    handleContentChange,
    handlePaste,
    handleFocus,
    handleBlur,
    handleKeyDown,
    applyFormat,
  };
};
