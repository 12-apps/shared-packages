import type { ReactNode, RefObject } from "react";

/**
 * What the step form asks of its scroll service (FUT-7310), in words both
 * renderers share: no DOM type, no React Native type. `scroll-area.tsx` answers
 * it from the browser's page; `scroll-area.native.tsx` on a device, where the
 * bars are drawn in place and `@12-apps/ui`'s `Box` brings a block into view.
 * WHEN something is revealed is the screen's rule (`discount-step-form`,
 * `step-effects`); HOW is the service's.
 */

/** The scroll area as the sticky bars need it; every length in px, measured. */
export interface ScrollArea {
  height: number | null;
  /**
   * The dialog surface's own paint (colour and, in a dark theme, the elevation
   * overlay), read off the first painted ancestor: the sticky bars wear it, so
   * they are the surface rather than a band of another shade over it.
   */
  surface: { backgroundColor: string; backgroundImage: string } | null;
  /** The space between the area's top edge and the form: the chrome reaches across it to the edge. */
  padTop: number;
  /** The space between the form and the area's bottom edge: the bar reaches across it to the edge. */
  padBottom: number;
  /**
   * The area's OWN top and bottom padding: a sticky offset counts from inside
   * it, so a bar that sticks at the very edge sticks at minus this.
   */
  ownTop: number;
  ownBottom: number;
}

/** Nothing measured: a test DOM, a device, the first frame. */
export const UNMEASURED_AREA: ScrollArea = { height: null, surface: null, padTop: 0, padBottom: 0, ownTop: 0, ownBottom: 0 };

/** How much of the scroll area the bars cover, read when a reveal runs. */
export interface FormInsets {
  topInset: () => number;
  bottomInset: () => number;
}

/** The blocks of "Regras" a status-strip chip goes to. */
export type RevealBlockName = "activation" | "window" | "limits" | "firstOrder" | "switches";

/** Where a strip chip goes: a field by its test id when it is drawn, else its block. */
export interface ChipTarget {
  testId?: string;
  block: RevealBlockName;
}

/** What a block a chip goes to carries, spread on its box. */
export interface RevealBlockProps {
  "data-reveal"?: RevealBlockName;
  revealKey?: number;
}

/** A sticky bar's holder: the bar's own node, the measured area, what it holds. */
export interface StickyProps<Node> {
  holder: RefObject<Node | null>;
  area: ScrollArea;
  /** A device's way to bring the bar into view (`FormReveal.barProps`); the browser's page is scrolled instead. */
  revealKey?: number;
  children: ReactNode;
}

/** The reveals of the step form, each called by the rule that decides when. */
export interface FormReveal<ListProps> {
  /** The caret to the first refused field of the step with this test id, shown between the bars. */
  focusField: (stepTestId: string) => void;
  /** The submit bar into view, and the caret to the submit when nothing in the form holds it. */
  bar: () => void;
  /** Follows the block a change made appear, by its selector, while it settles; the answer stops it. */
  followAppeared: (selector: string) => (() => void) | undefined;
  /** Follows a strip chip's target inside the step with this test id (the step when it is absent). */
  followChip: (target: ChipTarget, stepTestId: string) => (() => void) | undefined;
  /** What the step list takes for its own reveal of an opened card. */
  listProps: ListProps;
  /** What the submit bar carries: a device's key for `bar()`; nothing in a browser. */
  barProps: { revealKey?: number };
  /** What the face of the step the chips go to carries: a device's key when the chip's own block is not drawn. */
  stepProps: { revealKey?: number };
  /** What a block a chip goes to carries. */
  blockProps: (name: RevealBlockName) => RevealBlockProps;
}
