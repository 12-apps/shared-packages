/**
 * THE CONTRACT BOTH `StatusMark` RENDERERS HONOUR.
 *
 * No MUI and no react-native here: this file ships in both declaration outputs.
 */

/**
 * The mark's colour. A signal paints its soft ground and its `main` ink;
 * `neutral` the hover wash and the secondary ink; `inherit` takes the ink of
 * what it sits in (a chip's label), for a dot.
 */
export type StatusMarkTone = 'success' | 'warning' | 'error' | 'info' | 'neutral' | 'inherit';

export interface StatusMarkBaseProps {
  tone: StatusMarkTone;
  /**
   * One character drawn in the circle (✓, !, –). Without one the mark is a
   * solid dot in the tone's ink.
   */
  glyph?: string;
  /**
   * What a screen reader hears ("Done", "Missing"). Without one the mark is
   * decoration and hidden from assistive technology: say the state in words
   * beside it.
   */
  label?: string;
  /** Diameter in design px. Default 22 with a glyph, 8 for a dot. */
  size?: number;
  testID?: string;
  dataTestId?: string;
}
