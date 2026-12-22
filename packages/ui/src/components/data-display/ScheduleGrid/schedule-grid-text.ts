import type * as React from 'react';

import type { ScheduleBlockBreak, ScheduleGridBlock } from './ScheduleGrid.types';

/** THE GRID'S WORDS, the same on both renderers: how a label may wrap, and what a block is called. */

/** A range ("11h–23h") breaks before or after it, never at its dash; a spaced dash ("11h – 23h") keeps its spaces. */
export function keepRangesWhole(node: React.ReactNode): React.ReactNode {
  return typeof node === 'string' ? node.replace(/(\S)–(\S)/g, '$1\u2060–\u2060$2') : node;
}

/** A label wraps between words, never inside "Seg 19/10": the space before a number holds. */
export function keepDatesWhole(label: string): string {
  return label.replace(/ (?=\d)/g, '\u00a0');
}

/** A block's full text: its own `title`, else its label and its note. */
export const titleOf = (block: ScheduleGridBlock): string => block.title ?? [block.label, block.note].filter(Boolean).join(' · ');

/** A break kept inside its block whatever the host sent, or `null` when nothing of it is left. */
export function breakInside(span: ScheduleBlockBreak): ScheduleBlockBreak | null {
  const start = Math.min(1, Math.max(0, span.start));
  const end = Math.min(1, Math.max(0, span.end));
  return end > start ? { start, end } : null;
}
