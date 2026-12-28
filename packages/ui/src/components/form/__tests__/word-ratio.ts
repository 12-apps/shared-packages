import { blend, decomposeColor, rgbValues } from '../../../tokens/color';
import { exactRatio } from '../Button/Button.hover';

/** The opacity a box shows at, faded by every box around it. */
const opacityOf = (box: HTMLElement | null): number =>
  box ? Number(getComputedStyle(box).opacity || 1) * opacityOf(box.parentElement) : 1;

/** The ratio an element's text paints at over `page`, with the opacity of every box around it. */
export function wordRatio(element: HTMLElement, page: string): number {
  const { color } = getComputedStyle(element);
  const shown = (decomposeColor(color).values[3] ?? 1) * opacityOf(element);
  return exactRatio(rgbValues(blend(page, color, shown)), rgbValues(page));
}
