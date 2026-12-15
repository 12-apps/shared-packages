import type * as React from 'react';

import { APP_FRAME_BREAKPOINTS } from './AppFrame.metrics';

/**
 * THE APP SHELL'S FRAME, ON BOTH RENDERERS.
 *
 * Four nested parts an app shell is built from, so a shell needs no `sx` of
 * its own:
 *
 *   <AppFrame direction="row">                      the fixed viewport: 100dvh, nothing scrolls
 *     <AppFrame.Row contents={!wide}>               the rail and the page side by side, or nothing
 *       {rail or drawer}
 *       <AppFrame.Column bottomInset=… bottomBar=…> the page's column, ending in the bottom bar
 *         {top bar}
 *         <AppFrame.Main>…</AppFrame.Main>          the one scroll region, the `<main>` landmark
 *         {bottom bar}
 *
 * `AppFrame.Row` is the SAME element at every width: `contents` only stops it
 * laying anything out (`display: contents`), so crossing a breakpoint never
 * moves the page to a new place in the tree, and React never remounts it.
 *
 * This file imports no MUI and no react-native: it is in both declaration
 * outputs.
 */

/** Spacing units, one value or one per breakpoint (MUI's keys, read mobile first). */
export type AppFrameSpacing = number | Partial<Record<AppFrameBreakpoint, number>>;
export type AppFrameBreakpoint = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface AppFrameIds {
  testID?: string;
  dataTestId?: string;
  'data-testid'?: string;
}

export interface AppFrameBaseProps extends AppFrameIds {
  children?: React.ReactNode;
  /** How the frame's children sit: `column` (a top bar over the rest) or `row` (a drawer beside the column). */
  direction?: 'row' | 'column';
}

export interface AppFrameRowBaseProps extends AppFrameIds {
  children?: React.ReactNode;
  /**
   * Lay nothing out: the row's children sit in the frame as if the row were
   * not there (`display: contents`). The element stays, so its children keep
   * their place in the tree. Otherwise the row is a flex row that takes the
   * room left, and the positioning parent of what lays over the page.
   */
  contents?: boolean;
}

/** The element holding a page's own bar, named as data: by its test id, or by an attribute it carries. */
export type AppFrameBarSlot = { testId: string } | { attribute: string };

/** The bar docked at the column's foot, as the column must know it. */
export interface AppFrameBottomBar {
  /** A bar is docked there; at the narrowest width `--app-bottom-inset` becomes the shorter bar's height. */
  docked: boolean;
  /** The bar is folded to its icons (focus mode): its shorter height, and the raised button keeps its own size. */
  compact?: boolean;
}

export interface AppFrameColumnBaseProps extends AppFrameIds {
  children?: React.ReactNode;
  /**
   * The bottom bar's full height, safe area included, as a CSS length
   * (`calc(3.75rem + env(safe-area-inset-bottom))`): the column publishes it as
   * `--app-bottom-inset`, which every overlay floating over the page clears.
   * `0px` when there is no bar. Web only.
   */
  bottomInset?: string;
  /** The bar at the column's foot, or none. Decides the narrowest width's bar sizes. */
  bottomBar?: AppFrameBottomBar | null;
  /**
   * The children that hold a bar inside them, besides a `nav` that is the
   * column's own child. The `nav` inside each is the bottom bar too: it stands
   * over the page's own stacked content and takes the narrowest width's sizes.
   */
  barSlots?: readonly AppFrameBarSlot[];
  /** The test id the bar's raised action ends with. Default `-primary`, `SectionNav`'s own name for it. */
  raisedActionSuffix?: string;
  /** The test id of the top bar inside the column: drawn with smaller gaps and padding at the narrowest width. */
  headerTestId?: string;
}

export interface AppFrameMainBaseProps extends AppFrameIds {
  children?: React.ReactNode;
  /** The landmark the region is on the web. Default `main`. Native draws a `ScrollView`. */
  as?: 'main' | 'section' | 'div';
  /** Padding, in spacing units, per breakpoint. Default `{ xs: 2, md: 3 }`, the page gutter. */
  p?: AppFrameSpacing;
}

/** The spacing units in force at `width` px: the largest breakpoint at or under it that is set. */
export function spacingAt(spacing: AppFrameSpacing, width: number): number {
  if (typeof spacing === 'number') return spacing;
  const order: AppFrameBreakpoint[] = ['xs', 'sm', 'md', 'lg', 'xl'];
  let units = 0;
  for (const key of order) {
    const value = spacing[key];
    if (value !== undefined && width >= APP_FRAME_BREAKPOINTS[key]) units = value;
  }
  return units;
}
