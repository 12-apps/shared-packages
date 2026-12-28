import type { CreatableSelectOption } from './CreatableSelect.base';

/** Starts the create row's key, so it can never collide with an option's value. */
export const CREATE_PREFIX = ' create:';

/**
 * What the create row would create from the typed text: nothing for blank text,
 * nor for the name of an option that exists, whatever its case.
 */
export function newLabelFrom(typed: string, options: ReadonlyArray<CreatableSelectOption>): string | null {
  const name = typed.trim();
  if (name === '') return null;
  return options.some((option) => option.label.toLowerCase() === name.toLowerCase()) ? null : name;
}
