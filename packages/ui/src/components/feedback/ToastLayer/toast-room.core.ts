import * as React from 'react';

import { TOAST_SENTENCE_BASIS, TOAST_SENTENCE_FLOOR } from './ToastLayer.metrics';

/** A measured box: `useMeasure`'s own size, `null` before the first measure. */
interface Box {
  width: number | null;
  height: number | null;
}

export interface CardBoxes {
  row: Box;
  /** The sentence with its mark and paddings, as tall as the card lets it be. */
  sentence: Box;
  /** The sentence's text, as tall as it is. */
  text: Box;
  /** The buttons together, or `null` with none. */
  buttons: Box | null;
}

/** What turns the metrics into px of the screen: the theme's spacing, and design px at its density and text size. */
export interface CardUnits {
  spacing: (units: number) => number;
  design: (px: number) => number;
}

export interface CardRoom {
  /** The buttons stand under the sentence; `null` before the first measure. */
  stacked: boolean | null;
  /** The sentence is taller than what is left for it. */
  scrolls: boolean;
  /** The height under which the card would lose a button, in px. */
  floor: number;
}

const UNREAD: CardRoom = { stacked: null, scrolls: false, floor: 0 };

/**
 * How a card shares its room. A row that wraps cannot give way in height, so
 * the card asks here whether its buttons would wrap (the test a wrapping row
 * makes: do both fit side by side?) and draws one line or one column, where the
 * sentence is what shrinks. Only widths decide it: the height it leads to never
 * changes the answer.
 */
export function cardRoom({ row, sentence, text, buttons }: CardBoxes, { spacing, design }: CardUnits): CardRoom {
  if (!row.width || !text.height) return UNREAD;
  const beside = buttons === null ? 0 : design(TOAST_SENTENCE_BASIS) + spacing(1.5) + (buttons.width ?? 0);
  // A browser lays out in 64ths of a px.
  const stacked = beside > row.width + 0.05;
  const least = Math.min(text.height, design(TOAST_SENTENCE_FLOOR)) + spacing(1);
  const reach = buttons?.height ?? 0;
  return {
    stacked,
    scrolls: text.height + spacing(1) > (sentence.height ?? Infinity) + 1,
    floor: spacing(2) + (stacked ? least + spacing(0.5) + reach : Math.max(least, reach)),
  };
}

/** How a card tells its frame the height it cannot go under. */
export const CardFloorContext = React.createContext<((floor: number) => void) | null>(null);

/** Before the paint in a browser; a server has none, and React warns of one there. */
const useBeforePaint = 'document' in globalThis ? React.useLayoutEffect : React.useEffect;

/** Hands `floor` to the frame around the card, and takes it back with the card. */
export function useCardFloor(floor: number): void {
  const hold = React.useContext(CardFloorContext);
  useBeforePaint(() => {
    hold?.(floor);
    return () => hold?.(0);
  }, [hold, floor]);
}
