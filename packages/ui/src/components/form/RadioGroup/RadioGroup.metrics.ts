import type { RadioOption } from './RadioGroup.base';

/**
 * THE NUMBERS BEHIND `columns`, FOR BOTH RENDERERS.
 *
 * A label longer than {@link RADIO_LONG_LABEL_CHARS} characters ("Expedição
 * “Expedição Delivery”") is long: in a column narrower than about 230px it
 * stacks one word per line. So a group holding one takes a single column while
 * the group itself is narrower than {@link RADIO_ONE_COLUMN_BELOW}px (two
 * columns of under ~230px each), and keeps its columns from there up, where
 * one column would leave the width empty. Short labels keep their columns at
 * every width. The group's own width decides it, never the viewport's.
 */
export const RADIO_LONG_LABEL_CHARS = 24;
export const RADIO_ONE_COLUMN_BELOW = 480;

/** Whether any option's label is long enough to need a column of its own on a narrow group. */
export const hasLongLabel = (options: readonly RadioOption[]): boolean =>
  options.some((option) => option.label.length > RADIO_LONG_LABEL_CHARS);

/**
 * How many columns a group asking for `columns` draws at `width` px (`null`
 * before it is measured, drawn as narrow): one while a long label meets a
 * narrow group, else `columns` (at least one, whole).
 */
export function columnsAt(columns: number, options: readonly RadioOption[], width: number | null): number {
  const asked = Math.max(1, Math.floor(columns));
  if (asked === 1 || !hasLongLabel(options)) return asked;
  return width !== null && width >= RADIO_ONE_COLUMN_BELOW ? asked : 1;
}

/** The `tiles` look, in px: the radio's icon (its ring is 20/24 of it) and padding, the two text sizes, and the fade of a disabled tile. */
export const TILE = { minHeight: 48, icon: 18, inset: 4, label: 14, note: 12, lineHeight: 1.3, disabledOpacity: 0.45 } as const;

/** The wash that grows from a card's centre, at its strongest. */
export const CARD_WASH = 0.1;

/** How much of the colour each face of a chosen card paints; `hovered` is any card's under the pointer. */
export const CARD_TINT = { compact: 0.08, roomy: 0.05, glass: 0.1, hovered: 0.02 } as const;
