/**
 * The accent card's numbers (see `Card.accent.ts`): px and spacing units, read
 * by each renderer through its own theme.
 */
export const CARD_ACCENT = {
  /** The border all round, px. */
  borderWidth: 1,
  /** The accent edge, px. */
  edgeWidth: 4,
  /** The ring all round under `accentSide="all"`, px. */
  ringWidth: 2,
  /** The corner, as a multiple of the theme's base radius (`shape.borderRadius`). */
  radiusFactor: 1.5,
  /** Padding, in spacing units. */
  paddingY: 1.75,
  paddingX: 2,
} as const;
