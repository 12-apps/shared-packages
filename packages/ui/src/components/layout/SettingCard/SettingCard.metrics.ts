import { TAP_FLOOR_PX, tapReach } from '../../../platform/tap-reach';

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
  infoTapTarget: TAP_FLOOR_PX,
  /** Above and below the glyph: minus its reach to the floor, (40 - 16) / 2, so the title row keeps its height. */
  infoTapMarginBlock: -tapReach(16),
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
} as const;

/** The grid's default gap, in theme SPACING units (not px): what `sx`'s `gap: 2` means. */
export const SETTING_GRID_GAP_UNITS = 2;

/** How faded a group's dependent rows are while the main switch is off. */
export const SETTING_GROUP_INACTIVE_OPACITY = 0.5;

/**
 * The family's paddings and gaps, in theme SPACING units: the web hands them to
 * `theme.spacing`, and native to its own.
 */
export const SETTING_SPACE = {
  /** The card surface: round its content, and between its lines. */
  cardPadding: 2.5,
  cardGap: 1.5,
  /** A flat `row`: above and below, and between its lines. */
  rowPaddingY: 1.25,
  rowGap: 0.5,
  /** Between the title, its action, the status pill and the [i]. */
  titleGap: 1,
  /** Between the saving spinner and the switch. */
  controlGap: 1,
  /** Between the inactive hint's glyph and its sentence. */
  hintGap: 1,
  /** Between the open card's form, disclosure, failure line and actions. */
  bodyGap: 2,
  /** Above the text a "learn more" opens. */
  learnMoreGap: 1,
  /** Between Cancel and Save. */
  actionsGap: 1,
} as const;

/** What centres the hint's 16 px glyph on the first 20 px line of its sentence, in design px. */
export const SETTING_HINT_GLYPH_TOP = 2;

/** The most lines a card's summary shows before the rest goes behind the [i]. */
export const SUMMARY_MAX_LINES = 2;
