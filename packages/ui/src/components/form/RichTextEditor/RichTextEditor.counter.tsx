import Box from '@mui/material/Box/index.js';
import Typography from '@mui/material/Typography/index.js';
import { useTheme, type Theme } from '@mui/material/styles/index.js';
import type { FC } from 'react';
import React, { useLayoutEffect, useRef, useState } from 'react';

// Where the limit words are drawn: on the counter's row, left of it when that
// row has room there, else right of it (a counter wrapped onto a row of its own
// starts that row); otherwise hung just under the counter.
export type LimitWordsPlacement = 'before' | 'after' | 'below';

export interface RowRoom {
  before: number;
  after: number;
}

// An item that takes room on `row`: laid out, not growing (the spacer that
// pushes the counter right is free room, not an item), and level with it.
const takesRoomOn = (item: Element, row: DOMRect): DOMRect | null => {
  const rect = item.getBoundingClientRect();
  const isItem = rect.width > 0 && getComputedStyle(item).flexGrow === '0';
  return isItem && rect.top < row.bottom && rect.bottom > row.top ? rect : null;
};

// The toolbar's inline padding, in CSS pixels: where its content starts and ends.
const insetOf = (element: Element) => {
  const style = getComputedStyle(element);
  return { start: Number.parseFloat(style.paddingLeft) || 0, end: Number.parseFloat(style.paddingRight) || 0 };
};

// The free room either side of `counter` on its own row of the toolbar: up to
// the nearest item sharing the row, or the toolbar's content edge.
export const rowRoomOf = (counter: HTMLElement, toolbar: HTMLElement): RowRoom => {
  const box = counter.getBoundingClientRect();
  const frame = toolbar.getBoundingClientRect();
  const inset = insetOf(toolbar);
  let start = frame.left + inset.start;
  let end = frame.right - inset.end;
  for (const item of Array.from(toolbar.children)) {
    const rect = item === counter ? null : takesRoomOn(item, box);
    if (rect && rect.right <= box.left) start = Math.max(start, rect.right);
    if (rect && rect.left >= box.right) end = Math.min(end, rect.left);
  }
  const margin = Number.parseFloat(getComputedStyle(counter).marginRight) || 0;
  return { before: box.left - start, after: end - box.right - margin };
};

// A theme length (`8px`, or `0.5rem` in a rem-based theme) in CSS pixels.
const pxOf = (length: string): number => {
  const value = Number.parseFloat(length) || 0;
  if (!length.endsWith('rem')) return value;
  return value * (Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 0);
};

// The words' own width, without the padding the `below` label adds.
const textWidthOf = (words: HTMLElement): number => {
  const style = getComputedStyle(words);
  const padding = (Number.parseFloat(style.paddingLeft) || 0) + (Number.parseFloat(style.paddingRight) || 0);
  return words.getBoundingClientRect().width - padding;
};

// The first side of the counter where the words, and the gap they keep from
// it, fit; under it when neither does.
export const placementFor = (width: number, gap: number, room: RowRoom): LimitWordsPlacement => {
  if (width <= 0) return 'below';
  if (width + gap <= room.before) return 'before';
  return width + gap <= room.after ? 'after' : 'below';
};

const placementOf = (anchor: HTMLElement, words: HTMLElement, gap: string): LimitWordsPlacement => {
  const toolbar = anchor.parentElement;
  return toolbar ? placementFor(textWidthOf(words), pxOf(gap), rowRoomOf(anchor, toolbar)) : 'below';
};

// Measured before paint, and again whenever the toolbar's width changes while
// the words are up, so they never cover a button.
const usePlacement = (shown: boolean) => {
  const gap = useTheme().spacing(1);
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const wordsRef = useRef<HTMLSpanElement | null>(null);
  const [placement, setPlacement] = useState<LimitWordsPlacement>('below');

  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    if (!shown || !anchor) return undefined;
    const measure = () => {
      if (wordsRef.current) setPlacement(placementOf(anchor, wordsRef.current, gap));
    };
    measure();
    if (typeof ResizeObserver === 'undefined' || !anchor.parentElement) return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(anchor.parentElement);
    return () => observer.disconnect();
  }, [shown, gap]);

  return { anchorRef, wordsRef, placement };
};

const PLACED_SX = {
  before: { top: '50%', right: '100%', mr: 1, transform: 'translateY(-50%)' },
  after: { top: '50%', left: '100%', ml: 1, transform: 'translateY(-50%)' },
  below: {
    top: '100%',
    right: 0,
    mt: 0.5,
    px: 1,
    py: 0.25,
    borderRadius: 1,
    backgroundColor: (theme: Theme) => theme.palette.background.paper,
    boxShadow: (theme: Theme) => theme.shadows[2],
  },
} as const;

// Out of flow, so the toolbar is laid out exactly as with no words at all:
// they come and go without moving a row, the counter or the text. The polite
// live region in RichTextEditor speaks them; this copy is only seen.
const LimitWords: FC<{ words: string; placement: LimitWordsPlacement; wordsRef: React.Ref<HTMLSpanElement> }> = ({
  words,
  placement,
  wordsRef,
}) => (
  <Typography
    ref={wordsRef}
    variant="caption"
    color="error"
    aria-hidden
    data-testid="editor-limit-reached"
    data-placement={placement}
    sx={{ position: 'absolute', whiteSpace: 'nowrap', pointerEvents: 'none', ...PLACED_SX[placement] }}
  >
    {words}
  </Typography>
);

export interface LimitCounterProps {
  maxLength: number;
  characterCount: number;
  limitReached: boolean;
  words: string;
}

// The n/max counter, and the limit words attached to it. The box takes its
// row's full height, so the words hung under it clear every button on the row.
export const LimitCounter: FC<LimitCounterProps> = ({ maxLength, characterCount, limitReached, words }) => {
  const { anchorRef, wordsRef, placement } = usePlacement(limitReached);

  return (
    <Box
      ref={anchorRef}
      data-testid="editor-limit-group"
      sx={{ position: 'relative', display: 'flex', alignItems: 'center', alignSelf: 'stretch', mr: 1 }}
    >
      {limitReached && <LimitWords words={words} placement={placement} wordsRef={wordsRef} />}
      <Typography
        variant="caption"
        // Turns red in the last fifth of the allowance.
        color={characterCount > maxLength * 0.8 ? 'error' : 'text.secondary'}
        data-testid="editor-counter"
      >
        {characterCount}/{maxLength}
      </Typography>
    </Box>
  );
};
