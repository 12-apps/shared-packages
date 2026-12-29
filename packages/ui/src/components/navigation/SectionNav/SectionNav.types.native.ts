import type { ElementType } from 'react';

import type { SectionNavCopy } from '../../../copy';

import type { SectionNavAction, SectionNavDestination } from './SectionNav.base';

export type {
  SectionNavAction,
  SectionNavBack,
  SectionNavBadge,
  SectionNavDestination,
  SectionNavEntry,
  SectionNavGroup,
  SectionNavMenu,
} from './SectionNav.base';

/**
 * The native nav is the web's `bar`, with no `more` slot and with a `primary`
 * that acts on tap. The rail and the sheets are the web's alone.
 */
export interface SectionNavProps {
  /** A bottom bar: the destinations, with `primary` as a raised button in the middle. */
  layout: 'bar';
  /** The navigation landmark's accessible name. */
  label: string;
  /**
   * The slots. Each one acts through its `onSelect`: a destination's `href` is
   * accepted and not followed, since a device has no address to go to.
   * At 320 wide, at most four slots beside a `primary`: with a
   * fifth, a long count on the last one leaves the others under 44.
   */
  destinations: SectionNavDestination[];
  /** The raised button in the middle of the bar, drawn with its label under it. */
  primary?: SectionNavAction;
  /** Accepted so that one call serves both builds, and not used: see `destinations`. */
  linkComponent?: ElementType;
  /** The nav's own words. REQUIRED: the component carries none. */
  copy: SectionNavCopy;
  /** Prefix for every test id. Defaults to `"section-nav"`. */
  dataTestId?: string;
  /**
   * Icons only, a size down: 48 rather than 60, the raised button 40 rather
   * than 52, no captions. Every label stays its control's accessible name.
   * Defaults to `false`.
   */
  compact?: boolean;
}

/** How the bar is drawn: `compact` is `SectionNavProps.compact`. */
export interface SectionNavBarOptions {
  compact?: boolean;
  /**
   * The device's bottom safe-area inset, in design px. Defaults to the inset at
   * LAUNCH, which goes stale once the device turns or the window is split: a
   * host that allows either passes the live one, `useSafeAreaInsets().bottom`.
   */
  bottomInset?: number;
}
