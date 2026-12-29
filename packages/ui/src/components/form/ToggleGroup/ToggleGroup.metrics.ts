import { TAP_FLOOR_PX } from '../../../platform/tap-reach';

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

/** `fit`: parts sized to their labels, never under the tap floor each way (40 x 40, UI review FUT-5010 r1). */
export const FIT_PART: SegmentPart = {
  minWidth: TAP_FLOOR_PX,
  minHeight: TAP_FLOOR_PX,
  px: 0.875,
  py: 0.5,
  lineHeight: 1.25,
  nowrap: false,
  fontSize: 13,
  chosenWeight: 500,
};

/** The `framed` look's frame, design px: its corner and the padding round the parts. */
export const FRAMED_FRAME = { radius: 6, padding: 4 } as const;

/** Each grouped or framed part's side padding and type size on the web, design px. */
export const SIZE_MAP = {
  xs: { side: 8, fontSize: 12 },
  sm: { side: 12, fontSize: 14 },
  md: { side: 16, fontSize: 16 },
  lg: { side: 20, fontSize: 18 },
  xl: { side: 24, fontSize: 20 },
};

/** How much of the colour the chosen part's ground takes under `selection={tinted}`. */
export const TINT_ALPHA = 0.1;

/** A grouped part's label weights, the numbers `Text` draws them at. */
export const GROUPED_LABEL_WEIGHTS = { regular: 400, medium: 500, semibold: 600, bold: 700 } as const;

/** The gap between a `framed` part's icon and the label under it (`iconPosition="top"`), design px. */
export const FRAMED_STACK_GAP = 1;

/** `partMinWidth` as the `segmented` and `fit` looks read it: `'content'` is the `framed` look's. */
export const leastWidthPx = (least: number | 'content' | undefined): number | undefined =>
  typeof least === 'number' ? least : undefined;

/** What the grouped look draws a part with when the caller sizes it (`partMinHeight`, `partPaddingX`, `labelSize`, `labelWeight`, `groupHeight`). */
export interface GroupedSizing {
  /** Design px. */
  minHeight?: number;
  /** Spacing units. */
  px?: number;
  /** Design px. */
  fontSize?: number;
  fontWeight: number;
  /** Design px. */
  groupHeight?: number;
}

/** The grouped look's sizing from the props; unset keys keep the size's own. */
export function groupedSizing(props: {
  /**
   * The grouped and framed looks read the caller's sizing (`framed` not
   * `groupHeight`); `segmented` and `fit` take theirs from the look.
   */
  look?: 'grouped' | 'segmented' | 'fit' | 'framed';
  partMinHeight?: number;
  partPaddingX?: number;
  labelSize?: number;
  labelWeight?: keyof typeof GROUPED_LABEL_WEIGHTS;
  groupHeight?: number;
}): GroupedSizing {
  if (props.look === 'segmented' || props.look === 'fit') return { fontWeight: GROUPED_LABEL_WEIGHTS.medium };
  return {
    minHeight: props.partMinHeight,
    px: props.partPaddingX,
    fontSize: props.labelSize,
    fontWeight: GROUPED_LABEL_WEIGHTS[props.labelWeight ?? 'medium'],
    groupHeight: props.look === 'framed' ? undefined : props.groupHeight,
  };
}

/** The part's numbers for a look and tone, with the caller's `partMinWidth`, `partMinHeight` and `partPaddingX` over them. */
export function segmentPart(
  look: 'segmented' | 'fit',
  tone: 'surface' | 'field',
  ...[least, tallest, sides]: [number | undefined, number | undefined, number | undefined]
): SegmentPart {
  const base = look === 'fit' ? FIT_PART : SEGMENTED_PART[tone];
  return { ...base, minWidth: least ?? base.minWidth, minHeight: tallest ?? base.minHeight, px: sides ?? base.px };
}
