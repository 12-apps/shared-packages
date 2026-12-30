import type { ElementType } from 'react';

import type { SectionNavCopy } from '../../../copy';

import type { SectionNavAction, SectionNavBack, SectionNavDestination, SectionNavMenu } from './SectionNav.base';

export type {
  SectionNavAction,
  SectionNavBack,
  SectionNavBadge,
  SectionNavDestination,
  SectionNavEntry,
  SectionNavGroup,
  SectionNavMenu,
} from './SectionNav.base';

export interface SectionNavProps {
  /**
   * `bar` — a bottom tab bar for a phone: the destinations, `more` as the last
   * slot, and `primary` as a raised button in the middle.
   *
   * `rail` — a vertical list for a wide screen: `back` and `heading` on top,
   * a `primary` menu as one button that opens it, the destinations, and
   * `more`'s entries listed.
   */
  layout: 'bar' | 'rail';
  /** The navigation landmark's accessible name. */
  label: string;
  /**
   * The slots.
   * At 320 wide, at most four slots (`more` included) beside a `primary`: with a
   * fifth, a long count on the last one leaves the others under 44.
   */
  destinations: SectionNavDestination[];
  /**
   * The raised button in the middle of the bar: a menu it opens as a sheet,
   * or an action it does on tap (drawn with its label under it).
   */
  primary?: SectionNavMenu | SectionNavAction;
  /** The last slot of the bar. Its badge, and its quiet badge, are the sums of its entries'. */
  more?: SectionNavMenu;
  /** Rail only: the way back out of the section. */
  back?: SectionNavBack;
  /** Rail only: a heading above the destinations. */
  heading?: string;
  /**
   * The component every `href` renders through — a router's link adapter that
   * takes `href`. Omitted, a plain `<a>` is used and navigation reloads.
   */
  linkComponent?: ElementType;
  /** The nav's own words. REQUIRED — the component carries none. */
  copy: SectionNavCopy;
  /** Prefix for every `data-testid`. Defaults to `"section-nav"`. */
  dataTestId?: string;
  /**
   * Icons only, a size down — for a host that folds its chrome so the content
   * gets the screen (a "focus mode"). Every label stays its control's
   * accessible name and `title`; nothing is removed, only drawn smaller.
   *
   * `bar` — 48px instead of 60, the raised button 40px instead of 52, no
   * captions; `sectionNavBarInset(theme, { compact: true })` is its inset.
   * `rail` — every row, the way back and the create button as their icon only,
   * headings out of sight, for a column 64px wide (the host sets the width).
   * Defaults to `false`.
   */
  compact?: boolean;
}
