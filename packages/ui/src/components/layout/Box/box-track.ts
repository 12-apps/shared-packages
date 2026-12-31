/**
 * One grid track: design px (`104`), the content's size (`auto`,
 * `min-content`, `max-content`), a share of the free room (`'1fr'`).
 */
export type BoxTrackSize = number | 'auto' | 'min-content' | 'max-content' | `${number}fr`;
/** A track, or a range a track stays between (`{ min: 'min-content', max: 104 }`: CSS's `minmax`). */
export type BoxTrack = BoxTrackSize | { min: BoxTrackSize; max: BoxTrackSize };
/**
 * As many equal columns as fit the box, each at least `min` wide: design px,
 * or an `em` of the box's own text (`'11em'`), so larger text means fewer
 * columns; `'4em + 11px'` adds what does not grow with the text, a border or a
 * padding. A box too narrow for `atLeast` of them (1 when unset) still draws
 * that many, narrower than `min`. However wide the box, never more than
 * `atMost` (no limit when unset), unless `atLeast` asks for more.
 */
export interface BoxFillColumns {
  min: number | `${number}em` | `${number}em + ${number}px`;
  atLeast?: number;
  atMost?: number;
}
/** A number of equal columns (`2`: each `minmax(0, 1fr)`, so long content never widens one), each column's track, or as many as fit ({@link BoxFillColumns}). */
export type BoxColumns = number | readonly BoxTrack[] | BoxFillColumns;
