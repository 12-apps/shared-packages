import type { KeyboardEvent } from "react";

import type { EnterConfirms } from "./enter-confirms.types";

/**
 * A browser's half (`enter-confirms.types`; a device's is
 * `enter-confirms.native.ts`): any Enter pressed in a field confirms, like the
 * button, one tap less (UX3). Shift, Ctrl, Alt or Meta held, or a word still
 * being composed, change nothing; the fields' own `onSubmit` would hear a bare
 * Enter alone. An Enter on a button stays the button's.
 */
export function enterConfirms(
  confirm: () => void,
): EnterConfirms<{ onKeyDown: (event: KeyboardEvent<HTMLElement>) => void }, object> {
  return {
    boxProps: {
      onKeyDown: (event) => {
        if (event.key !== "Enter" || (event.target as HTMLElement).tagName !== "INPUT") return;
        event.preventDefault();
        confirm();
      },
    },
    fieldProps: {},
  };
}
