import type { BoxBackground, BoxBorderColor, BoxBorderWidth, BoxTint } from '../../layout/Box/Box.base';
import type { ColorValue } from '../../../tokens/vocabulary';

import type { TableStripeColor, TableVariant } from './Table.base';

/**
 * Every colour the native table draws with, in one place. Each entry is a
 * neutral key the native primitives resolve against the current theme
 * (`Box`'s `bg` and `borderColor`, `Text`'s and `Icon`'s `color`), so no hex
 * lives in the table. A change of the table's ink (FUT-8229) is one line here.
 */
export interface TableInk {
  headerBg: BoxBackground;
  rowBg: BoxBackground;
  selectedRowBg: BoxBackground;
  rule: BoxBorderColor;
  headerText: ColorValue;
  emptyText: ColorValue;
  sortIcon: ColorValue;
  columnShown: ColorValue;
  columnHidden: ColorValue;
  sectionBg: BoxBackground;
  sectionText: ColorValue;
}

export const TABLE_INK: TableInk = {
  /** The header row's fill. */
  headerBg: 'sunken',
  /** A body row's fill, and a selected row's. */
  rowBg: 'transparent',
  selectedRowBg: 'selected',
  /** The rule under the header and between rows. */
  rule: 'divider',
  /** The header labels: the muted ink. */
  headerText: 'neutral',
  /** The empty state's message. */
  emptyText: 'neutral',
  /** The sort arrow on the sorted column. */
  sortIcon: 'primary',
  /** The column menu's box beside a shown column, and beside a hidden one. */
  columnShown: 'primary',
  columnHidden: 'neutral',
  /** A section's heading: the web's hover ground under the muted ink. */
  sectionBg: 'hover',
  sectionText: 'secondary',
};

/** What one variant paints: the table's surface, its header row and its rules. */
export interface TableVariantInk {
  /** The surface under the whole table; `undefined` leaves it unpainted. */
  surfaceBg?: BoxBackground;
  /** A see-through wash on the surface instead (the gradient's first stop). */
  surfaceTint?: BoxTint;
  /** A 1px frame round the table. */
  framed: boolean;
  /** The header row's fill, or wash. */
  headerBg: BoxBackground;
  headerTint?: BoxTint;
  /** The rule under the header, in px, when stronger than the rows' 1. */
  headerRule?: BoxBorderWidth;
}

/**
 * The variants as native draws them, after the precedent in Select's and
 * Avatar's NATIVE-NOTES: `glass` is the frame without the blur, `gradient`
 * paints its first stop flat. `default` is part A's look, unchanged.
 */
export const TABLE_VARIANT_INK: Readonly<Record<TableVariant, TableVariantInk>> = {
  default: { framed: false, headerBg: TABLE_INK.headerBg },
  striped: { framed: false, headerBg: TABLE_INK.headerBg },
  glass: { framed: true, headerBg: 'transparent' },
  minimal: { framed: false, headerBg: 'transparent' },
  gradient: {
    surfaceTint: { color: 'primary', alpha: 0.05 },
    framed: true,
    headerBg: 'transparent',
    headerTint: { color: 'primary', alpha: 0.15 },
  },
  plain: { framed: false, headerBg: 'transparent', headerRule: 2 },
};

/** A striped row: `neutral` is the hover ground, any accent a 0.15 wash of it (the web's `stripeRowColor`). */
export const stripeInk = (stripeColor: TableStripeColor): { bg?: BoxBackground; tint?: BoxTint } =>
  stripeColor === 'neutral' ? { bg: 'hover' } : { tint: { color: stripeColor, alpha: 0.15 } };

/** `glow`: a ring in this colour, `TABLE_GLOW_WIDTH` (Table.metrics.ts) wide; native has no blurred shadow. */
export const TABLE_GLOW_COLOR: BoxBorderColor = 'primary';

/** `pulse`: this wash over the table, fading out every `TABLE_PULSE_MS`. */
export const TABLE_PULSE_TINT: BoxTint = { color: 'primary', alpha: 0.1 };
export const TABLE_PULSE_MS = 2000;
