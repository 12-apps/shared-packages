/**
 * THE CONTRAST A THEME DECLARES, WITH NO RENDERER BEHIND IT (FUT-8028).
 *
 * A colour is a parameter of the theme and so is the contrast it is read at:
 * the host states both, and the fills and inks are computed from the pair. The
 * defaults are WCAG 2.1 AA. `text: 3` is what MUI's own `contrastThreshold`
 * asks for: it gives back the PALETTE this package built before the option
 * existed, and the components follow the 3.
 */
export interface UiContrast {
  /** Normal-size text on the fill or ground under it (WCAG 1.4.3). */
  text: number;
  /** Large text: 24px, or 18.66px bold (WCAG 1.4.3). */
  large: number;
  /** The boundary of a control, an icon, a focus ring (WCAG 1.4.11). */
  nonText: number;
}

/** What a host may state: any of the three; the rest keep their default. */
export type UiContrastOptions = Partial<UiContrast>;

export const DEFAULT_CONTRAST: Readonly<UiContrast> = { text: 4.5, large: 3, nonText: 3 };

/** The two ends of a WCAG ratio: a colour on itself, and black on white. */
const MIN_RATIO = 1;
const MAX_RATIO = 21;

const usable = (value: number | undefined, fallback: number): number =>
  typeof value === 'number' && value >= MIN_RATIO && value <= MAX_RATIO ? value : fallback;

/** Every key resolved; one that no pair of colours can make (`0`, `NaN`, `22`) falls back to its default. */
export const resolveContrast = (options: UiContrastOptions = {}): UiContrast => ({
  text: usable(options.text, DEFAULT_CONTRAST.text),
  large: usable(options.large, DEFAULT_CONTRAST.large),
  nonText: usable(options.nonText, DEFAULT_CONTRAST.nonText),
});
