import type { RowButtonBaseProps } from './RowButton.base';
import { ABSOLUTE_INK } from '../../../tokens/absolute-ink.core';
import { alpha } from '../../../tokens/color';
import { resolveContrast } from '../../../tokens/contrast.core';
import { absoluteAway, isTranslucent, paintedOver, rgbaValues, worstRatio } from '../../../tokens/hold-contrast';
import { fillAround } from '../../../tokens/page-around';
import { wordHere } from '../../../tokens/words-on-fill';

type RowState = { role: 'radio'; 'aria-checked': boolean } | { 'aria-pressed': boolean | undefined };

/** What the row says it is, on both renderers: one radio of a group, else a button that may be a toggle. */
export const rowState = ({ role, checked, pressed }: Pick<RowButtonBaseProps, 'role' | 'checked' | 'pressed'>): RowState =>
  role === 'radio' ? { role, 'aria-checked': checked === true } : { 'aria-pressed': pressed };

/** Whether a device says "selected": the current row, else a toggle that is on; a radio says "checked" instead. */
export const rowSelected = ({ role, current, pressed }: Pick<RowButtonBaseProps, 'role' | 'current' | 'pressed'>): boolean | undefined => {
  if (current) return true;
  return role === 'radio' ? undefined : pressed;
};

type RowTheme = Parameters<typeof wordHere>[0] & { palette: { action: { hover: string } } };

/**
 * The ground of a row under the pointer: the theme's hover wash. Where the row's words were calculated on a fill or on a
 * ground of its own, the wash is laid over that one, and turns away from the words where the theme's would dim them.
 */
export const rowWash = (around: RowTheme, inside: RowTheme, ground: string | undefined): string => {
  const wash = around.palette.action.hover;
  const own = inside !== around && ground !== undefined && !isTranslucent(ground) ? [ground] : undefined;
  const on = fillAround(inside) ?? own;
  if (on?.length !== 1) return wash;
  const ink = wordHere(inside, 'primary');
  const min = resolveContrast(around.contrast).text;
  const over = paintedOver([wash], on);
  const away = alpha(absoluteAway(ink, ABSOLUTE_INK), rgbaValues(wash)[3] ?? 1);
  return (worstRatio(ink, over, min) >= min ? over : paintedOver([away], on)).join();
};
