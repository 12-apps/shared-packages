import { blend, decomposeColor, rgbValues } from '../../../tokens/color';
import { exactRatio } from '../Button/Button.hover';

/** The ratio an element's text paints at over `page`, with the opacity of every box around it. */
export function wordRatio(element: HTMLElement, page: string): number {
  const color = getComputedStyle(element).color;
  let shown = decomposeColor(color).values[3] ?? 1;
  for (let box: HTMLElement | null = element; box; box = box.parentElement) {
    shown *= Number(getComputedStyle(box).opacity || 1);
  }
  return exactRatio(rgbValues(blend(page, color, shown)), rgbValues(page));
}
