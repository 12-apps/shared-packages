/** What the label of a control that is off reads at on its own ground: never under `min`, never over `max` where a colour can do both. */
export interface DisabledLabelRange {
  min: number;
  /** What the label is calculated for; it reads elsewhere in the range only where several grounds share one ink. */
  aim: number;
  max: number;
}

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
  /** The least a control's label reads at on a primary or secondary fill, which is painted as typed: what picks its ink. `text` where left out. */
  brand: number;
  /** The label of a control that is off. A range of its own: it follows neither `text` nor `nonText`, which WCAG 1.4.3 does not ask of an inactive control. */
  disabledLabel: DisabledLabelRange;
}

/** The numbers an ink that is on is held at: each a least, where {@link UiContrast.disabledLabel} is a range. */
export type ContrastLevel = Exclude<keyof UiContrast, 'disabledLabel'>;

/** What a host may state: any of them, and any part of the range; the rest keep their default. */
export type UiContrastOptions = Partial<Omit<UiContrast, 'disabledLabel'>> & { disabledLabel?: Partial<DisabledLabelRange> };

/** The default theme's numbers. What still states a ratio of its own (`./ink-over`, the native Button's hover) reads the theme's once it is moved. */
const DEFAULT_CONTRAST: Readonly<Omit<UiContrast, 'brand'>> = { text: 4.5, large: 3, nonText: 3, disabledLabel: { min: 2.8, aim: 3, max: 3.2 } };

/** The two ends of a WCAG ratio: a colour on itself, and black on white. */
const MIN_RATIO = 1;
const MAX_RATIO = 21;

const usable = (value: number | undefined, fallback: number): number =>
  typeof value === 'number' && value >= MIN_RATIO && value <= MAX_RATIO ? value : fallback;

/** The range resolved, in order: a `max` under the `min` is the `min`, and the `aim` lies between them. */
const resolveRange = (stated: Partial<DisabledLabelRange> = {}): DisabledLabelRange => {
  const { disabledLabel: own } = DEFAULT_CONTRAST;
  const min = usable(stated.min, own.min);
  const max = Math.max(min, usable(stated.max, own.max));
  return { min, aim: Math.min(max, Math.max(min, usable(stated.aim, own.aim))), max };
};

/** Every key resolved. A value that is no ratio (`0`, `111`, `NaN`) takes the default, as a wrong `density` does. */
export const resolveContrast = (options: UiContrastOptions = {}): UiContrast => {
  const text = usable(options.text, DEFAULT_CONTRAST.text);
  return {
    text,
    large: usable(options.large, DEFAULT_CONTRAST.large),
    nonText: usable(options.nonText, DEFAULT_CONTRAST.nonText),
    brand: usable(options.brand, text),
    disabledLabel: resolveRange(options.disabledLabel),
  };
};

/** What a theme states about contrast, both optional. */
export interface StatedContrast {
  /** The contrast the theme declares; the WCAG AA defaults where left out. */
  contrast?: UiContrastOptions;
  /** Whether a `caption` is drawn quieter; unset, it is. */
  captionFade?: boolean;
  /** The surfaces the host states beside its page and paper; MUI's `theme.uiSurfaces` on the web. */
  uiSurfaces?: { raised?: string; sunken?: string };
}
