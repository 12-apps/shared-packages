/**
 * What a combo's reward asks of the service that measures it (FUT-9321), in
 * words both renderers share. `reward-parts.ts` reads a browser's page;
 * `reward-parts.native.ts` a device's layout event. WHERE the value's field
 * goes and whether the choices are a toggle is the screen's rule
 * (`combo-reward-fields`); the widths it decides from are the service's.
 */
export interface RewardMeasure<Props> {
  /** Spread on the box that holds the choices and the value's field. */
  measureProps: Props;
  /** The box's own width, in px; `null` where nothing can measure it. */
  width: number | null;
  /** What the equal parts need, in px, with every label on one line. */
  needed: number;
}

/**
 * What one part needs before a label wraps inside it, when nothing could
 * measure it (a test DOM, a device): the kind toggle's own figure for
 * "Porcentagem".
 */
export const FALLBACK_PART_PX = 136;
