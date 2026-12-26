/**
 * The web half of `onSubmit`: the caller's own `onKeyDown` first, then an
 * Enter it left alone (not prevented, not an input method composing a word)
 * is the person's submit. The Enter is prevented so a form around the field
 * does not submit it a second time.
 */
import type * as React from 'react';

type KeyDown = React.KeyboardEventHandler<HTMLDivElement>;

export function submitOnEnter(onSubmit: (() => void) | undefined, onKeyDown: KeyDown | undefined): KeyDown | undefined {
  if (onSubmit === undefined) return onKeyDown;
  return (event) => {
    onKeyDown?.(event);
    if (event.key !== 'Enter' || event.defaultPrevented || event.nativeEvent.isComposing) return;
    event.preventDefault();
    onSubmit();
  };
}
