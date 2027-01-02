import { useCallback, useRef, useState, type JSX, type ReactNode, type RefObject } from "react";

import { Box } from "@12-apps/ui/layout/Box";
import type { UseMeasure } from "@12-apps/ui/layout/WidthQuery";
import { REVEAL_SETTLE_MS } from "@12-apps/ui/utils";

import { UNMEASURED_AREA, type FormInsets, type FormReveal, type RevealBlockName, type RevealBlockProps, type ScrollArea, type StickyProps } from "./scroll-area.types";

export type { ChipTarget, RevealBlockName, RevealBlockProps, ScrollArea } from "./scroll-area.types";

/**
 * A device's half of the step form's scroll service (`scroll-area.types`;
 * the browser's is `scroll-area.tsx`).
 *
 * A device has no page to read: no computed style, no selector, no sticky
 * position. So the bars are drawn in place, at the head and the foot of the
 * form, and cover nothing; nothing of the scroller is measured; and a block is
 * brought into view by `@12-apps/ui`'s own `Box` (`revealKey`), which finds the
 * scrollers around it — the dialog's included — and moves them by
 * `revealDelta`. The form owns no scroller, so it hands none over.
 *
 * What a device cannot do yet, said rather than faked: the caret does not go
 * to a refused field (the fields are the library's, and are not reachable by a
 * selector there), and a block drawn by a builder outside this file (a new
 * combo group, a new schedule window) is not followed.
 */

/**
 * The node a bar's holder and the form's root are drawn as: the one the
 * library's `useMeasure` hands a ref to, so this file names no renderer.
 */
export type FrameNode = NonNullable<UseMeasure["ref"]["current"]>;

const NOTHING_COVERED: FormInsets = { topInset: () => 0, bottomInset: () => 0 };

/** The bars' holders; drawn in place, they cover none of the scroller. */
export function useInsets(): { chrome: RefObject<FrameNode | null>; bar: RefObject<FrameNode | null>; insets: FormInsets } {
  const chrome = useRef<FrameNode>(null);
  const bar = useRef<FrameNode>(null);
  return { chrome, bar, insets: NOTHING_COVERED };
}

/** Nothing is measured: the form is as tall as what it holds, and the bars reach across no padding. */
export const useScrollArea: (root: RefObject<FrameNode | null>) => ScrollArea = () => UNMEASURED_AREA;

/** No bar sticks over the side column, so nothing is kept clear of one. */
export const useHeight: (element: RefObject<FrameNode | null>) => number = () => 0;

/** The chrome's holder, at the head of the form: a hairline under it. Nothing is measured, so the holder's ref is not taken. */
export function StickyTop({ children }: StickyProps<FrameNode>): JSX.Element {
  return (
    <Box pt={1} pb={1} bordered="bottom" borderColor="divider">
      {children}
    </Box>
  );
}

/** The submit bar's holder, at the foot of the form: a hairline over it. */
export function StickyFoot({ revealKey, children }: StickyProps<FrameNode>): JSX.Element {
  return (
    <Box
      dataTestId="discount-submit-bar"
      mt={2}
      pt={1.5}
      pb={2}
      bordered="top"
      borderColor="divider"
      {...(revealKey === undefined ? {} : { revealKey })}
    >
      {children}
    </Box>
  );
}

/** A device's step list reveals an opened card by itself: it takes nothing. */
type StepListReveal = Record<never, never>;

const NO_LIST_PROPS: StepListReveal = {};

/** The key of the step itself, shown when a chip's block is not drawn. */
const STEP = "step";

/**
 * A device's reveals: each call gives its block a new `revealKey`, which the
 * library's `Box` answers by bringing it into view, and takes the key back once
 * the move has settled, so a block drawn again later does not move the page.
 */
export const useFormReveal: (frame: {
  root: RefObject<FrameNode | null>;
  chrome: RefObject<FrameNode | null>;
  bar: RefObject<FrameNode | null>;
  insets: FormInsets;
}) => FormReveal<StepListReveal> = () => {
  const [keys, setKeys] = useState<Readonly<Record<string, number>>>({});
  const count = useRef(0);
  const show = useCallback((name: string): (() => void) => {
    count.current += 1;
    const key = count.current;
    setKeys((current) => ({ ...current, [name]: key }));
    const forget = (): void =>
      setKeys((current) => {
        if (current[name] !== key) return current;
        return Object.fromEntries(Object.entries(current).filter(([held]) => held !== name));
      });
    const timer = setTimeout(forget, REVEAL_SETTLE_MS);
    return () => {
      clearTimeout(timer);
      forget();
    };
  }, []);
  // The blocks THIS render draws, each named as it takes its props: a chip is
  // followed once its step is drawn, so the set it reads is complete.
  const drawn = new Set<RevealBlockName>();
  const { bar: barKey, [STEP]: stepKey } = keys;
  return {
    focusField: () => undefined,
    bar: () => {
      show("bar");
    },
    followAppeared: () => undefined,
    followChip: (target) => {
      const stopBlock = show(target.block);
      if (drawn.has(target.block)) return stopBlock;
      const stopStep = show(STEP);
      return () => {
        stopBlock();
        stopStep();
      };
    },
    listProps: NO_LIST_PROPS,
    barProps: barKey === undefined ? {} : { revealKey: barKey },
    stepProps: stepKey === undefined ? {} : { revealKey: stepKey },
    blockProps: (name): RevealBlockProps => {
      drawn.add(name);
      const key = keys[name];
      return key === undefined ? {} : { revealKey: key };
    },
  };
};

/** A card's one-line width: nothing a device can measure before it draws, so the form keeps its fallback. */
export const oneLineWidth: (group: FrameNode) => number | null = () => null;

/** A device has no sideways scroll to keep the form out of: the holder only lets the form shrink. */
export function ClipAcross({ children }: { children: ReactNode }): JSX.Element {
  return <Box minWidth={0}>{children}</Box>;
}
