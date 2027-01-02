"use client";

import { useEffect, useRef, useState, type JSX, type ReactNode, type RefObject } from "react";

import { Box } from "@12-apps/ui/mui/Box";
import { followBlock, revealBlock } from "@12-apps/ui/utils";

import { UNMEASURED_AREA, type ChipTarget, type FormInsets, type FormReveal, type RevealBlockProps, type ScrollArea, type StickyProps } from "./scroll-area.types";

export type { ChipTarget, RevealBlockName, RevealBlockProps, ScrollArea } from "./scroll-area.types";

/** The node a bar's holder and the form's root are drawn as. */
export type FrameNode = HTMLDivElement;

/**
 * The dialog's scroll area, as the step form's sticky bars need it (FUT-4477):
 * where it is, how tall, its padding, its paint, and how much of it the bars
 * cover for a reveal. Measured, because the dialog is the library's to shape.
 *
 * The browser's half of the form's scroll service (`scroll-area.types`); a
 * device's is `scroll-area.native.tsx`.
 */

/** The first ancestor (or the element) that paints a background, as it paints it. */
function surfaceOf(element: HTMLElement): ScrollArea["surface"] {
  for (let node: HTMLElement | null = element; node; node = node.parentElement) {
    const style = getComputedStyle(node);
    const painted = style.backgroundColor !== "rgba(0, 0, 0, 0)" && style.backgroundColor !== "transparent";
    if (painted || style.backgroundImage !== "none") {
      return { backgroundColor: style.backgroundColor, backgroundImage: style.backgroundImage };
    }
  }
  return null;
}

/** The scroll area an element scrolls in, or null. */
function scrollAreaOf(element: HTMLElement | null): HTMLElement | null {
  let area = element?.parentElement ?? null;
  while (area && !["auto", "scroll"].includes(getComputedStyle(area).overflowY)) area = area.parentElement;
  return area;
}

/**
 * How much of the scroll area the sticky bars cover, from its top and from its
 * bottom: where they actually sit, the area's own padding included — a sticky
 * bar rests inside that padding, so its height alone fell short by it.
 */
export function useInsets(): { chrome: RefObject<HTMLDivElement | null>; bar: RefObject<HTMLDivElement | null>; insets: FormInsets } {
  const chrome = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const covered = (from: "top" | "bottom"): number => {
    const element = from === "top" ? chrome.current : bar.current;
    const area = scrollAreaOf(element);
    if (!element || !area) return element?.offsetHeight ?? 0;
    const box = element.getBoundingClientRect();
    const frame = area.getBoundingClientRect();
    return from === "top" ? box.bottom - frame.top : frame.bottom - box.top;
  };
  return { chrome, bar, insets: { topInset: () => covered("top"), bottomInset: () => covered("bottom") } };
}

const px = (value: string): number => parseFloat(value) || 0;

/** What one box between the form and the scroller adds above and below it. */
function boxGaps(style: CSSStyleDeclaration, own: boolean): { top: number; bottom: number } {
  const top = px(style.paddingTop) + (own ? 0 : px(style.borderTopWidth) + px(style.marginTop));
  const bottom = px(style.paddingBottom) + (own ? 0 : px(style.borderBottomWidth) + px(style.marginBottom));
  return { top, bottom };
}

/** The padding, borders and margins between `from` (exclusive) and the scroller (its padding only). */
function gapsBetween(from: HTMLElement, scroller: HTMLElement): { top: number; bottom: number; ownTop: number; ownBottom: number } {
  let top = 0;
  let bottom = 0;
  for (let node = from.parentElement; node && node !== scroller; node = node.parentElement) {
    const gaps = boxGaps(getComputedStyle(node), false);
    top += gaps.top;
    bottom += gaps.bottom;
  }
  const own = boxGaps(getComputedStyle(scroller), true);
  return { top: top + own.top, bottom: bottom + own.bottom, ownTop: own.top, ownBottom: own.bottom };
}

/**
 * The height of the scroll area the form sits in, less every padding between
 * the area's edges and the form: the form fills it, so the submit bar rests on
 * the dialog's bottom edge even when the steps are short (the prototype's
 * footer), and sticks there when they are not — with nothing left to scroll:
 * the chrome and the bar reach across those paddings with negative margins,
 * so they add no height.
 * Measured, because the dialog's own shape is the library's to decide: the
 * sheet pads its scroller, the wide modal pads a box inside it.
 */
export function useScrollArea(root: RefObject<HTMLElement | null>): ScrollArea {
  const [area, setArea] = useState<ScrollArea>(UNMEASURED_AREA);
  useEffect(() => {
    // No ResizeObserver, no layout to follow (a test DOM): nothing is walked.
    if (typeof ResizeObserver === "undefined") return undefined;
    const form = root.current;
    const area = scrollAreaOf(form);
    if (!form || !area) return undefined;
    const scroller = area;
    const measure = (): void => {
      const { top, bottom, ownTop, ownBottom } = gapsBetween(form, scroller);
      const inner = scroller.clientHeight - top - bottom;
      setArea({ height: inner > 0 ? inner : null, surface: surfaceOf(scroller), padTop: top, padBottom: bottom, ownTop, ownBottom });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(scroller);
    measure();
    return () => observer.disconnect();
  }, [root]);
  return area;
}

/** An element's height, kept current: the chrome grows with its pendências panel. */
export function useHeight(element: RefObject<HTMLElement | null>): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const node = element.current;
    if (!node || typeof ResizeObserver === "undefined") return undefined;
    const measure = (): void => setHeight(node.offsetHeight);
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    measure();
    return () => observer.disconnect();
  }, [element]);
  return height;
}

/**
 * The chrome's block: pulled up across the space above the form to the area's
 * top edge, and sticky at that edge — so where it rests is where it sticks, it
 * never moves, and nothing scrolls by above it. A hairline under it.
 */
function stickyTopSx(area: ScrollArea) {
  return {
    position: "sticky",
    top: -area.ownTop,
    mt: `${-area.padTop}px`,
    pt: 1,
    pb: 1,
    zIndex: 1,
    borderBottom: 1,
    borderColor: "divider",
    ...paintOf(area),
  } as const;
}

/** The dialog surface's paint for a sticky bar, or the paper colour until it is read. */
function paintOf(area: { surface: ScrollArea["surface"] }): Record<string, string> {
  return area.surface ?? { bgcolor: "background.paper" };
}

/** The chrome's holder, sticky at the scroll area's top edge. */
export function StickyTop({ holder, area, children }: StickyProps<FrameNode>): JSX.Element {
  return (
    <Box ref={holder} sx={stickyTopSx(area)}>
      {children}
    </Box>
  );
}

/** The submit bar's holder, sticky at the scroll area's bottom edge. */
export function StickyFoot({ holder, area, children }: StickyProps<FrameNode>): JSX.Element {
  return (
    <Box
      ref={holder}
      data-testid="discount-submit-bar"
      sx={{
        // Pulled down across the space under the form to the area's bottom
        // edge, and sticky at that edge: it rests where it sticks, never moves.
        position: "sticky",
        bottom: -area.ownBottom,
        mb: `${-area.padBottom}px`,
        zIndex: 1,
        ...paintOf(area),
        borderTop: 1,
        borderColor: "divider",
        pt: 1.5,
        pb: 2,
        mt: 2,
      }}
    >
      {children}
    </Box>
  );
}

/**
 * The field with its label above and its message below: the smallest box that
 * holds all three. One reveal of it — several smooth scrolls in a row would each
 * start from the old position — and where it is taller than the room between
 * the bars (320 × 568), its top reads first: the label, then the field.
 */
function fieldBlock(field: HTMLElement, scope: Element | null): HTMLElement {
  const owner = field.closest<HTMLElement>('[data-testid^="total-form-field-"]')?.dataset.testid;
  const message = owner ? scope?.querySelector<HTMLElement>(`[data-testid="${owner}-message"]`) : null;
  const label = field.id ? scope?.querySelector<HTMLElement>(`label[for="${CSS.escape(field.id)}"]`) : null;
  const parts = [label, message].filter((part): part is HTMLElement => part instanceof HTMLElement);
  let block: HTMLElement = field;
  while (block.parentElement && block !== scope && !parts.every((part) => block.contains(part))) block = block.parentElement;
  return block;
}

const byTestId = (id: string): string => `[data-testid="${id}"]`;

/** A chip's target as the page finds it: its field when drawn, else its block. */
function chipSelector(target: ChipTarget): string {
  const block = `[data-reveal="${target.block}"]`;
  return target.testId === undefined ? block : `${byTestId(target.testId)}, ${block}`;
}

/** What the browser's step list takes: the bars' insets, and the bars it re-reveals on a resize of. */
interface StepListReveal {
  reveal: FormInsets;
  revealWatch: readonly (Element | null)[];
}

/** The browser's reveals: the page is read, and scrolled between the sticky bars as they stand then. */
export function useFormReveal({
  root,
  chrome,
  bar,
  insets,
}: {
  root: RefObject<FrameNode | null>;
  chrome: RefObject<FrameNode | null>;
  bar: RefObject<FrameNode | null>;
  insets: FormInsets;
}): FormReveal<StepListReveal> {
  return {
    focusField: (stepTestId) => {
      const scope = root.current?.querySelector(byTestId(stepTestId));
      const field = scope?.querySelector<HTMLElement>('[aria-invalid="true"]');
      if (!field) return;
      field.focus({ preventScroll: true });
      revealBlock(fieldBlock(field, scope ?? null), insets);
    },
    bar: () => {
      revealBlock(bar.current, insets);
      const caret = document.activeElement;
      const lost = caret === null || caret === document.body || !root.current?.contains(caret);
      if (lost) bar.current?.querySelector<HTMLElement>(byTestId("discount-form-submit"))?.focus({ preventScroll: true });
    },
    followAppeared: (selector) => followBlock(root.current?.querySelector<HTMLElement>(selector) ?? null, insets),
    followChip: (target, stepTestId) => {
      const step = root.current?.querySelector<HTMLElement>(byTestId(stepTestId)) ?? null;
      return followBlock(step?.querySelector<HTMLElement>(chipSelector(target)) ?? step, insets);
    },
    listProps: { reveal: insets, revealWatch: [chrome.current, bar.current] },
    barProps: {},
    stepProps: {},
    blockProps: (name): RevealBlockProps => ({ "data-reveal": name }),
  };
}

/**
 * The widest card's width with its NAME on one line: a hidden clone of each
 * `radio` of the group, measured beside it. The example line under the name may
 * wrap — the prototype's own cards wrap it at 1280 — so the clone leaves it out.
 * Null where nothing measures (a test DOM).
 */
export function oneLineWidth(group: FrameNode): number | null {
  const cards = [...group.querySelectorAll<HTMLElement>('[role="radio"]')];
  const widest = Math.max(0, ...cards.map(naturalWidth));
  return widest > 0 ? widest : null;
}

function naturalWidth(card: HTMLElement): number {
  const clone = card.cloneNode(true) as HTMLElement;
  Object.assign(clone.style, { position: "absolute", visibility: "hidden", width: "auto", minWidth: "0", whiteSpace: "nowrap" });
  clone.querySelectorAll<HTMLElement>("[data-description]").forEach((line) => line.remove());
  (card.parentElement ?? document.body).appendChild(clone);
  const width = clone.getBoundingClientRect().width;
  clone.remove();
  return width;
}

/**
 * Keeps what reaches sideways past the form out of the dialog's scroller.
 *
 * `clip`, not `hidden`: a checked switch's hit area reaches 24 px past its
 * track (the input is three tracks wide), which the sheet's 16 px gutter
 * turned into an 8 px sideways scroll of the whole form. Clipping keeps that
 * overflow out of the scroller without making a second one.
 */
export function ClipAcross({ children }: { children: ReactNode }): JSX.Element {
  return <Box sx={{ minWidth: 0, overflowX: "clip" }}>{children}</Box>;
}
