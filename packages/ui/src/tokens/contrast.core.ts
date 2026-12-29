/**
 * THE CONTRAST A THEME DECLARES, WITH NO RENDERER BEHIND IT (FUT-8028).
 *
 * A colour is a parameter of the theme and so is the contrast it is read at:
 * the host states both, and the fills and inks are computed from the pair. The
 * defaults are WCAG AA: 4.5:1 for text, 3:1 for large text and for what is not text.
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

/** The default theme's numbers. What still states a ratio of its own (`./ink-over`, the native Button's hover) reads the theme's once it is moved. */
const DEFAULT_CONTRAST: Readonly<UiContrast> = { text: 4.5, large: 3, nonText: 3 };

/** The two ends of a WCAG ratio: a colour on itself, and black on white. */
const MIN_RATIO = 1;
const MAX_RATIO = 21;

const usable = (value: number | undefined, fallback: number): number =>
  typeof value === 'number' && !Number.isNaN(value) ? Math.min(MAX_RATIO, Math.max(MIN_RATIO, value)) : fallback;

/**
 * Every key resolved. A number past an end of the scale is that end (`111` asks for all there is,
 * 21); only one left out, or not a number, takes the default.
 */
export const resolveContrast = (options: UiContrastOptions = {}): UiContrast => ({
  text: usable(options.text, DEFAULT_CONTRAST.text),
  large: usable(options.large, DEFAULT_CONTRAST.large),
  nonText: usable(options.nonText, DEFAULT_CONTRAST.nonText),
});

/** What a theme states about contrast, both optional. */
export interface StatedContrast {
  /** The contrast the theme declares; the WCAG AA defaults where left out. */
  contrast?: UiContrastOptions;
  /** The surfaces the host states beside its page and paper; MUI's `theme.uiSurfaces` on the web. */
  uiSurfaces?: { raised?: string; sunken?: string };
}
