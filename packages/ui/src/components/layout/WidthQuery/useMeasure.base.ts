/**
 * THE CONTRACT BOTH `useMeasure` RENDERERS HONOUR.
 *
 * `useMeasure()` gives the props to spread on one element (`measureProps`,
 * whose `ref` is also returned on its own) and that element's own
 * `width` and `height` in px (CSS px on the web, dp on native), `null` until
 * the first measure, then current on every resize. It is the measure
 * `WidthQuery` and `Columns` draw with, in hook form, for a screen that needs
 * the size itself (a picture scaled to its box) rather than a layout chosen
 * from it.
 *
 * No MUI, no DOM type and no react-native here: this file ships in both
 * declaration outputs.
 */
export interface MeasuredSize {
  /** The element's own width in px, or `null` before the first measure. */
  width: number | null;
  /** The element's own height in px, or `null` before the first measure. */
  height: number | null;
}

export interface UseMeasureBase<R, P extends { ref: R }> extends MeasuredSize {
  /** The measured element, once it is mounted; one element per hook. */
  ref: R;
  /**
   * What the measured element carries, spread on it: `{ ref }` on the web,
   * `{ ref, onLayout }` on native, where a view learns its size only from its
   * layout event. Spreading it is the one way a screen measures on both.
   */
  measureProps: P;
}

/** Before the first measure. */
export const UNMEASURED: MeasuredSize = { width: null, height: null };

/**
 * The next size to keep: the previous object when nothing moved, so a resize
 * event that changes nothing renders nothing.
 */
export function nextSize(previous: MeasuredSize, width: number, height: number): MeasuredSize {
  return previous.width === width && previous.height === height ? previous : { width, height };
}
