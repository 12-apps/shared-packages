/**
 * THE CONTRACT BOTH CARDS IMPLEMENT, ON BOTH RENDERERS.
 *
 * `BaseCard` (a tile) and `BaseListCard` (a row) are one object seen from two
 * angles, so the surface — variant, colour, selectability, draggability,
 * emphasis and state — is declared once and spread into both. This file
 * imports neither MUI nor react-native: the web styles (`card-surface.ts`) and
 * the native look (`card-surface.native.tsx`) both read it.
 */

/**
 * How much chrome the surface claims. Button's vocabulary, spelled Button's
 * way: a card and a button are both surfaces the operator presses, and having
 * one say `outline` while the other says `outlined` taxes everyone who writes
 * both. Chip's `filled | outlined` was the wrong model — a chip is a token in a
 * sentence and has only those two things to say.
 */
export type CardSurfaceVariant = "outline" | "ghost" | "text" | "glass";

/** The theme colour a card's selection and emphasis are drawn in. */
export type CardSurfaceColor =
  | "primary"
  | "secondary"
  | "success"
  | "warning"
  | "error"
  | "info";

/**
 * Why this card is asking to be noticed.
 *
 * ONE union, not six booleans. `glow`/`pulse`/`animate`/`bounce`/`shimmer`
 * combined into 32 states of which about three meant anything —
 * `pulse + shimmer + bounce` is not a thing anyone wants, and every one of
 * those combinations was a state somebody could reach by accident.
 */
export type CardEmphasis =
  /** Nothing. The overwhelming default. */
  | "none"
  /** Look here now: an accent bar, and a ring that beats six times and settles. */
  | "attention"
  /** This just arrived: an accent bar and one fade-in. */
  | "new";

/** A row and a tile carry emphasis differently — see `emphasisSx`. */
export type CardShape = "row" | "tile";

/**
 * What this record IS, as opposed to how it looks.
 *
 * `dimmed` only greyed pixels, which left a cancelled row's buttons live and
 * clickable. This carries the meaning, so the card can also stop offering
 * actions on something that cannot be acted on.
 */
export type CardState = "default" | "cancelled" | "disabled";

/** The surface props both renderers honour (the web adds `className` and `target`). */
export interface CardSurfaceBaseProps {
  /** How much chrome the surface claims. Defaults to `outline`. */
  variant?: CardSurfaceVariant;
  /** Theme colour for selection and emphasis. Defaults to `primary`. */
  color?: CardSurfaceColor;
  /**
   * Can this card be selected — and does it show it?
   *
   * The capability, separate from the handler. `selectable` gets the checkbox
   * AND the selected treatment; `selectable={false}` has neither, however
   * `selected` is set, so a stale flag arriving with the data cannot make a
   * read-only row render as picked. Defaults to whether `onToggleSelect` exists.
   */
  selectable?: boolean;
  /** Whether this card is currently in the selection. */
  selected?: boolean;
  /**
   * Opt OUT of dragging even inside a drag container.
   *
   * Draggability is the container's decision (see `data-views-drag`); this is
   * the card's veto — a pinned row, a summary line, a record that may not move.
   */
  draggable?: boolean;
  /**
   * Where this card leads.
   *
   * PREFER THIS TO `onClick`. A clickable `<div>` cannot be cmd-clicked,
   * middle-clicked or "copy link address"'d, and wrapping interactive children
   * in a click handler is the a11y violation it looks like. With `href` the
   * title is a real `<a>` stretched over the card by a pseudo-element: one
   * whole-row target, correct tab order, every browser affordance intact, and
   * the buttons inside stay ordinary buttons. On native a press moves through
   * the host's navigator, as `navigation/Link` does.
   */
  href?: string;
  /** Card click, for a card that does not navigate. See `href` first. */
  onClick?: () => void;
  /** What this record is. `cancelled`/`disabled` also suppress the actions. */
  state?: CardState;
  /** Why this card is asking to be noticed. Defaults to `none`. */
  emphasis?: CardEmphasis;
  /**
   * One id; the parts derive from it (`${testId}-checkbox`, `-drag`, `-menu`,
   * `-value`). A prop per slot would have been `checkboxTestId`,
   * `menuTestId`, `valueTestId`… one for every part anybody ever tested.
   */
  testId?: string;
  "aria-label"?: string;
}

/** Every slot's test id, derived from the card's one. */
export function slotTestIds(testId: string | undefined): (slot: string) => string | undefined {
  return (slot) => (testId ? `${testId}-${slot}` : undefined);
}

/** Is this card selectable? Explicit wins; otherwise a handler implies it. */
export function isSelectable(
  props: Pick<CardSurfaceBaseProps, "selectable"> & { onToggleSelect?: () => void },
): boolean {
  return props.selectable ?? props.onToggleSelect != null;
}

/** Can this record be acted on at all? */
export function isActionable(state: CardState | undefined): boolean {
  return state !== "disabled" && state !== "cancelled";
}
