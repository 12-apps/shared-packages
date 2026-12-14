/**
 * The numbers the `segmented` and `fit` looks are drawn with, read by both
 * renderers: design px for sizes (the web passes them through `rem`), spacing
 * units for padding. Taken from the screens that drew these looks by hand
 * before the library carried them (the product editor's "Como vende" and
 * "Seguir o horário", Configuração's one-line questions).
 */
export const SEGMENT_FRAME = {
  /** The one border's corner, design px. */
  radius: 8,
} as const;

export interface SegmentPart {
  minWidth: number;
  minHeight: number;
  /** Spacing units. */
  px: number;
  /** Spacing units. */
  py: number;
  /** A unitless line height, or none (the button's own). */
  lineHeight?: number;
  /** Labels never wrap. */
  nowrap: boolean;
  /** Design px, or none (the size's own). */
  fontSize?: number;
  /** The chosen part's weight. */
  chosenWeight: number;
}

/** `segmented`, per tone. */
export const SEGMENTED_PART: Record<'surface' | 'field', SegmentPart> = {
  surface: { minWidth: 0, minHeight: 44, px: 1, py: 0.75, lineHeight: 1.25, nowrap: false, chosenWeight: 600 },
  field: { minWidth: 0, minHeight: 44, px: 0.5, py: 0, nowrap: true, chosenWeight: 600 },
};

/** `fit`: parts sized to their labels, never under 40 x 40 (UI review FUT-5010 r1). */
export const FIT_PART: SegmentPart = {
  minWidth: 40,
  minHeight: 40,
  px: 0.875,
  py: 0.5,
  lineHeight: 1.25,
  nowrap: false,
  fontSize: 13,
  chosenWeight: 500,
};

/** The part's numbers for a look and tone, with the caller's `partMinWidth`, `partMinHeight` and `partPaddingX` over them. */
export function segmentPart(
  look: 'segmented' | 'fit',
  tone: 'surface' | 'field',
  ...[least, tallest, sides]: [number | undefined, number | undefined, number | undefined]
): SegmentPart {
  const base = look === 'fit' ? FIT_PART : SEGMENTED_PART[tone];
  return { ...base, minWidth: least ?? base.minWidth, minHeight: tallest ?? base.minHeight, px: sides ?? base.px };
}
