import type { ReactNode } from 'react';

/** A slot's badge: how many wait, or `'!'` for something that is not a count. */
export type SectionNavBadge = number | '!';

/** What an action slot opens, and whether it is open now. */
export interface SectionNavPopup {
  /** What the slot opens: a `dialog` (a panel, a sheet) or a `menu` of choices. */
  popup: 'dialog' | 'menu';
  /** Whether it is open now. The host opens and closes it. */
  open: boolean;
}

/** How a control of the nav is told apart by who hears it and by who counts its taps. */
export interface SectionNavNames {
  /**
   * What assistive tech reads, where the visible label is too short on its
   * own. It is the control's WHOLE name: say in it any count the control draws,
   * and keep the visible label's words in it, so that voice control finds it.
   * Unset, the label (and its counts) name the control.
   */
  accessibleName?: string;
  /**
   * The control's name in the host's analytics, written on it as `data-track`.
   * A device draws no attribute: there the host counts in `onSelect`.
   */
  trackingName?: string;
}

/**
 * One slot of the section — a bar slot on a phone, a row in the rail.
 *
 * A slot either LEADS somewhere (`href`, rendered through `linkComponent`) or
 * DOES something (`onSelect`), the way a menu entry does. A bar of places is a
 * section's navigation; a bar of verbs is a screen's actions pinned at its
 * foot, and it is the same bar, so the two cannot be drawn two ways. Give a
 * slot one or the other.
 */
export interface SectionNavDestination extends SectionNavNames {
  /** Stable key. Also the suffix of the slot's `data-testid`. */
  id: string;
  label: string;
  icon: ReactNode;
  href?: string;
  /**
   * What the slot does, for an action slot. Ignored while `disabled` or
   * `loading`; still called while `dimmed`.
   */
  onSelect?: () => void;
  /**
   * Drawn dimmed and not operable: the act exists here, and cannot be done
   * now. A native `disabled` button — a tap does nothing, and `onSelect` is
   * not called.
   */
  disabled?: boolean;
  /**
   * Drawn exactly like `disabled`, but still TAPPABLE: for an act the screen
   * cannot do now and should EXPLAIN when tapped. It reports
   * `aria-disabled="true"`, stays focusable, never lights up, and its
   * `onSelect` still fires so the host can answer with a message (why not,
   * and what would make it possible).
   */
  dimmed?: boolean;
  /**
   * A write this slot started is in flight — a spinner replaces the icon, the
   * slot reports `aria-busy` and `aria-disabled`, and a tap is ignored. It
   * stays focusable, so the keyboard does not lose its place mid-write.
   */
  loading?: boolean;
  /**
   * The control's own `data-testid`, in place of the one the nav derives. For
   * a host whose suites already drive an id of their own shape.
   */
  dataTestId?: string;
  /**
   * How many things behind this destination wait on the viewer. `0` and
   * `undefined` render no badge — "nothing waiting" and "not known yet" are
   * different claims and neither is a number. `'!'` says something waits that
   * is not a count (money still owed, a state to resolve).
   */
  badge?: SectionNavBadge;
  /**
   * A second, QUIET count beside `badge`: work that waits but asks nothing of
   * the viewer (a queue, a backlog), drawn as a neutral pill so it is never
   * read as a decision. Never summed into `badge`. `0` and `undefined` draw
   * nothing.
   */
  quietBadge?: number;
  /**
   * The quiet pill's accessible name, given its count ("3 queued"). The host
   * knows what its queue is; omitted, `copy.quietBadge` (else `copy.badge`)
   * names it.
   */
  quietBadgeLabel?: (count: number) => string;
  /**
   * For a link: the destination the viewer is on (`aria-current="page"`). For
   * an action slot: a toggle that is ON (`aria-pressed`). The host decides;
   * the nav never reads the URL.
   */
  active?: boolean;
  /**
   * For an action slot that opens something. The slot then reports
   * `aria-haspopup` and `aria-expanded` IN PLACE of `aria-pressed`: it is not a
   * toggle. `active` still lights it. Ignored on a link (`href`).
   */
  opens?: SectionNavPopup;
}

/**
 * One entry inside a menu — a sheet tile on a phone, a row in the rail.
 *
 * An entry either LEADS somewhere (`href`, rendered through `linkComponent`)
 * or DOES something (`onSelect`). Give it one or the other.
 */
export interface SectionNavEntry {
  id: string;
  label: string;
  /** A second line under the label. Shown by `list` groups and in the rail. */
  description?: string;
  icon: ReactNode;
  href?: string;
  onSelect?: () => void;
  badge?: SectionNavBadge;
  /**
   * A second, QUIET count beside `badge`: work that waits but asks nothing of
   * the viewer (a queue, a backlog), drawn as a neutral pill so it is never
   * read as a decision. Never summed into `badge`. `0` and `undefined` draw
   * nothing.
   */
  quietBadge?: number;
  /**
   * The quiet pill's accessible name, given its count ("3 queued"). The host
   * knows what its queue is; omitted, `copy.quietBadge` (else `copy.badge`)
   * names it.
   */
  quietBadgeLabel?: (count: number) => string;
  active?: boolean;
  /** Drawn dimmed and not operable — a print already on its way, an act this state refuses. */
  disabled?: boolean;
  /**
   * The control's own `data-testid`, in place of the one the nav derives. For
   * a host whose suites already drive an id of their own shape.
   */
  dataTestId?: string;
}

/** A titled run of entries inside a menu. */
export interface SectionNavGroup {
  id: string;
  /** Heading above the entries. Omit for a group that needs none. */
  title?: string;
  /**
   * How the phone sheet draws the entries: `grid` is three tiles across,
   * `list` one row each with its description. The rail always lists.
   * Defaults to `list`.
   */
  layout?: 'grid' | 'list';
  entries: SectionNavEntry[];
}

/**
 * A menu the nav opens: the centred primary action, or the "more" slot.
 *
 * On a phone it opens as a bottom sheet over the page. In the rail, `more`
 * is listed under `title`, and `primary` is one button at the top that opens
 * its groups as an anchored menu named by `title` (FUT-3015).
 */
export interface SectionNavMenu extends SectionNavNames {
  /**
   * The trigger's accessible name, and the visible label of the "more" slot.
   * `accessibleName` and `trackingName` are the trigger's too: the rail lists
   * `more` with no trigger, and uses neither there.
   */
  label: string;
  icon: ReactNode;
  /** The sheet's heading, and the rail section's. */
  title: string;
  groups: SectionNavGroup[];
  /** The "more" slot's quiet pill name, given the rolled-up count of its entries' `quietBadge`. */
  quietBadgeLabel?: (count: number) => string;
  /** The trigger is drawn dimmed and does not open; in the rail every row of it is inert. */
  disabled?: boolean;
  /**
   * The control's own `data-testid`, in place of the one the nav derives. For
   * a host whose suites already drive an id of their own shape.
   */
  dataTestId?: string;
}

/**
 * The raised primary as a plain ACTION rather than a menu: one act, done on
 * tap. Its label is drawn under the button, because a bar of verbs names the
 * act it is for rather than leaving it to an icon.
 */
export interface SectionNavAction extends SectionNavNames {
  label: string;
  icon: ReactNode;
  onSelect: () => void;
  /** A native `disabled` button: a tap does nothing. */
  disabled?: boolean;
  /**
   * Drawn exactly like `disabled`, but still TAPPABLE: for an act the screen
   * cannot do now and should EXPLAIN when tapped. Reports
   * `aria-disabled="true"`, stays focusable, and `onSelect` still fires — the
   * host answers with why. A destination's `dimmed`, on the raised action.
   */
  dimmed?: boolean;
  /** In flight: a spinner, `aria-busy`, `aria-disabled`; focusable, and a tap is ignored. */
  loading?: boolean;
  /**
   * What the act opens, when it opens something: the button reports
   * `aria-haspopup` and `aria-expanded`. Its icon does not turn.
   */
  opens?: SectionNavPopup;
  /**
   * The control's own `data-testid`, in place of the one the nav derives. For
   * a host whose suites already drive an id of their own shape.
   */
  dataTestId?: string;
}

/** The way out of the section, drawn at the top of the rail. */
export interface SectionNavBack {
  label: string;
  href: string;
  icon?: ReactNode;
}
