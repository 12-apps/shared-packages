import type { RowButtonBaseProps } from './RowButton.base';

type RowState = { role: 'radio'; 'aria-checked': boolean } | { 'aria-pressed': boolean | undefined };

/** What the row says it is, on both renderers: one radio of a group, else a button that may be a toggle. */
export const rowState = ({ role, checked, pressed }: Pick<RowButtonBaseProps, 'role' | 'checked' | 'pressed'>): RowState =>
  role === 'radio' ? { role, 'aria-checked': checked === true } : { 'aria-pressed': pressed };

/** Whether a device says "selected": the current row, else a toggle that is on; a radio says "checked" instead. */
export const rowSelected = ({ role, current, pressed }: Pick<RowButtonBaseProps, 'role' | 'current' | 'pressed'>): boolean | undefined => {
  if (current) return true;
  return role === 'radio' ? undefined : pressed;
};
