/**
 * The setting-card family's lengths, in design px. The web reads every one
 * through `rem(theme, n)`, so they scale with the host's type scale.
 */
export const SETTING_CARD = {
  /** Between the icon and the title. */
  iconGap: 12,
  /** The spinner beside a switch while its flip is saving. */
  spinnerSize: 16,
  /** How far a group's dependent rows sit in from its main switch. */
  groupIndent: 24,
  /** The rule down the left of a group's dependent rows. */
  groupRuleWidth: 2,
  /** The narrowest a grid column gets by default. */
  gridMinColumnWidth: 320,
  /** The widest the [i]'s full-summary tooltip gets. */
  infoMaxWidth: 360,
  /**
   * The [i]'s tap target, the house 40 px floor (FUT-4443). The glyph stays 16 px
   * (`xs`); a negative margin of `(infoTapTarget - glyph) / 2` gives the box back
   * to the title row, so nothing moves.
   */
  infoTapTarget: 40,
  /** Above and below the glyph: (40 - 16) / 2, so the title row keeps its height. */
  infoTapMarginBlock: -12,
  /**
   * Beside the glyph: minus the title row's `gap` (8 px), not (40 - 16) / 2, so the
   * box ends where the status pill ends and never overlaps it.
   */
  infoTapMarginInline: -8,
  /**
   * The [i]'s keyboard focus ring: its width, and its offset from the box. The
   * offset is negative so the ring's OUTER edge is the 40 px box (a 40 px circle
   * round a 16 px glyph), instead of a 44 px one crowding the title and the pill.
   */
  infoFocusRingWidth: 2,
  infoFocusRingOffset: -2,
  /**
   * The switch's keyboard focus ring (FUT-6181): a 2 px outline round the
   * track, 2 px out, so the card shows between the ring and the track and the
   * ring is read against the card, not against the brand fill.
   */
  switchFocusRingWidth: 2,
  switchFocusRingOffset: 2,
  /**
   * How far a press on a toggle's row may travel, in CSS pixels, and still be
   * a tap (FUT-6181). Past it, a press that leaves words of the row selected
   * was a drag-select. A finger or a mouse wobbles a few pixels on a plain
   * tap; selecting even one short word moves further than this. A pointer
   * distance, measured in the event's client pixels, so not a rem.
   */
  rowTapSlop: 8,
} as const;

/** The grid's default gap, in theme SPACING units (not px): what `sx`'s `gap: 2` means. */
export const SETTING_GRID_GAP_UNITS = 2;

/** How faded a group's dependent rows are while the main switch is off. */
export const SETTING_GROUP_INACTIVE_OPACITY = 0.5;
