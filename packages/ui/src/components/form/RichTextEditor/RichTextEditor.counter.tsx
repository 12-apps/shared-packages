import Box from '@mui/material/Box/index.js';
import Typography from '@mui/material/Typography/index.js';
import { useTheme } from '@mui/material/styles/index.js';
import type { FC } from 'react';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { counterInk } from './RichTextEditor.inks';
import { COUNTER_WARNING_RATIO } from './RichTextEditor.base';

// Where the limit words are drawn: on the counter's row, left of it when that
// row has room there, else right of it (a counter wrapped onto a row of its own
// starts that row). Where neither side has room they are not drawn at all
// (`hidden`): the red counter and the live region say it, and nothing covers
// the text (FUT-6540, round 4).
export type LimitWordsPlacement = 'before' | 'after' | 'hidden';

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

// The first side of the counter where the words, and the gap they keep from
// it, fit; `hidden` when neither does, or when nothing was laid out.
export const placementFor = (width: number, gap: number, room: RowRoom): LimitWordsPlacement => {
  if (width <= 0) return 'hidden';
  if (width + gap <= room.before) return 'before';
  return width + gap <= room.after ? 'after' : 'hidden';
};

const placementOf = (anchor: HTMLElement, words: HTMLElement, gap: string): LimitWordsPlacement => {
  const toolbar = anchor.parentElement;
  const width = words.getBoundingClientRect().width;
  return toolbar ? placementFor(width, pxOf(gap), rowRoomOf(anchor, toolbar)) : 'hidden';
};

// Layout is read before paint in a browser; on a server there is none to read.
const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

// Measured before paint, again when the words change, and whenever the
// toolbar's width changes while they are up: widening the window shows them
// once they fit, narrowing it hides them before they would cover a button.
const usePlacement = (shown: boolean, words: string) => {
  const gap = useTheme().spacing(1);
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const wordsRef = useRef<HTMLSpanElement | null>(null);
  const [placement, setPlacement] = useState<LimitWordsPlacement>('hidden');

  useIsomorphicLayoutEffect(() => {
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
  }, [shown, gap, words]);

  return { anchorRef, wordsRef, placement };
};

// `hidden` keeps the words laid out on the counter's own row, so their width
// can be measured again on a resize, but draws nothing.
const PLACED_SX = {
  before: { top: '50%', right: '100%', mr: 1, transform: 'translateY(-50%)' },
  after: { top: '50%', left: '100%', ml: 1, transform: 'translateY(-50%)' },
  hidden: { top: '50%', right: 0, transform: 'translateY(-50%)', visibility: 'hidden' },
} as const;

// Out of flow, so the toolbar is laid out exactly as with no words at all:
// they come and go without moving a row, the counter or the text. The polite
// live region in RichTextEditor speaks them; this copy is only seen, and only
// where it fits beside the counter.
const LimitWords: FC<{ color: string; words: string; placement: LimitWordsPlacement; wordsRef: React.Ref<HTMLSpanElement> }> = ({
  color,
  words,
  placement,
  wordsRef,
}) => (
  <Typography
    ref={wordsRef}
    variant="caption"
    color={color}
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

// The n/max counter, and the limit words attached to it on its row.
export const LimitCounter: FC<LimitCounterProps> = ({ maxLength, characterCount, limitReached, words }) => {
  const { anchorRef, wordsRef, placement } = usePlacement(limitReached, words);
  const theme = useTheme();
  const warningInk = counterInk(theme, theme.palette.error.main);

  return (
    <Box
      ref={anchorRef}
      data-testid="editor-limit-group"
      sx={{ position: 'relative', display: 'flex', alignItems: 'center', alignSelf: 'stretch', mr: 1 }}
    >
      {limitReached && <LimitWords color={warningInk} words={words} placement={placement} wordsRef={wordsRef} />}
      <Typography
        variant="caption"
        // Turns red in the last fifth of the allowance.
        color={characterCount > maxLength * COUNTER_WARNING_RATIO ? warningInk : counterInk(theme)}
        data-testid="editor-counter"
      >
        {characterCount}/{maxLength}
      </Typography>
    </Box>
  );
};
