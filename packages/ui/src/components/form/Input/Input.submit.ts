/**
 * The web half of `onSubmit`: the caller's own `onKeyDown` first, then an
 * Enter it left alone is the person's submit. Only a bare Enter (no Shift,
 * Ctrl, Alt or Meta), not one an input method is composing (`isComposing`,
 * or Safari's keyCode 229 commit), and only from the field's own one-line
 * `<input>` while it takes typing: an Enter on an adornment's button stays
 * that button's, a multiline field keeps its newline, and a read-only or
 * disabled field submits nothing. That Enter is prevented so a form around
 * the field does not submit it a second time; any other is left alone.
 */
import type * as React from 'react';

type KeyDown = React.KeyboardEventHandler<HTMLDivElement>;

/** The IME's own keyCode: Safari commits a composed word with it after `compositionend`. */
const COMPOSING_KEY_CODE = 229;

function isBareEnter(event: React.KeyboardEvent<HTMLDivElement>): boolean {
  if (event.key !== 'Enter' || event.defaultPrevented) return false;
  if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === COMPOSING_KEY_CODE) return false;
  return !(event.shiftKey || event.ctrlKey || event.altKey || event.metaKey);
}

/** The field's own one-line input, taking typing: never an adornment, a textarea, or a field that is off. */
function isTypingField(target: EventTarget): boolean {
  return target instanceof HTMLInputElement && !target.readOnly && !target.disabled;
}

export function submitOnEnter(onSubmit: (() => void) | undefined, onKeyDown: KeyDown | undefined): KeyDown | undefined {
  if (onSubmit === undefined) return onKeyDown;
  return (event) => {
    onKeyDown?.(event);
    if (!isBareEnter(event) || !isTypingField(event.target)) return;
    event.preventDefault();
    onSubmit();
  };
}
