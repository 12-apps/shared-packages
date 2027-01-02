import type { EnterConfirms } from "./enter-confirms.types";

/**
 * A device's half (`enter-confirms.types`; a browser's is
 * `enter-confirms.ts`): the keyboard's return key confirms from the field that
 * has it, because a box on a device hears no key.
 */
export function enterConfirms(confirm: () => void): EnterConfirms<object, { onSubmit: () => void }> {
  return { boxProps: {}, fieldProps: { onSubmit: confirm } };
}
