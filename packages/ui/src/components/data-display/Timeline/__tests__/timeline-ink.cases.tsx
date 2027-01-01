import { screen, within } from '@testing-library/react';
import * as React from 'react';

import { readsOnGrounds, type Mark, type Renderer, type Word, washesShowOnTints } from '../../../../tokens/__tests__/reads-on-grounds';
import { paintsOf } from '../../../../tokens/__tests__/seen-in';
import type { TimelineBaseProps, TimelineItem } from '../Timeline.base';

/** A dot in the brand, then three colours a host brings: a light one, a mid grey and a dark one. */
const ITEMS: TimelineItem[] = [undefined, '#ffe082', '#777777', '#1a237e'].map((color, index) => ({
  id: `e${index}`,
  title: `Title ${index}`,
  description: `Description ${index}`,
  timestamp: `Time ${index}`,
  metadata: { Key: `value ${index}` },
  ...(color ? { color } : {}),
}));

const words = (): Word[] =>
  ITEMS.flatMap(({ title, description, timestamp }) => [title, description!, timestamp].map((text) => [text, screen.getByText(text)] as const));
const chips = (): Word[] => ITEMS.map((_, index) => [`chip ${index}`, screen.getByText(`Key: value ${index}`)] as const);

interface TimelineRenderer extends Renderer {
  Timeline: React.ComponentType<TimelineBaseProps>;
  /** The colour the disc inside a dot, or the toggle's glyph, is drawn in. */
  inkOf: (glyph: HTMLElement) => string;
}

/** A timeline's cards, its dots and its toggle (FUT-8239). */
export function timelineInkCases({ Timeline, inkOf, ...renderer }: TimelineRenderer): void {
  const discs = (): Mark[] =>
    screen.getAllByTestId('timeline-dot').map((dot, index) => [`dot ${index}`, inkOf(within(dot).getByTestId('item-icon-default')), dot] as const);
  const toggles = (): Mark[] =>
    screen.getAllByTestId('ExpandMoreIcon').map((glyph, index) => [`toggle ${index}`, inkOf(glyph), glyph.parentElement!] as const);
  /** The brand's dot and the line under it, each on what lies around the timeline. A dot in a host's colour is data. */
  const line = (): Mark[] =>
    ['timeline-dot', 'timeline-connector'].map((id) => {
      const part = screen.getAllByTestId(id)[0]!;
      return [id, paintsOf(part)[0]!, part.parentElement!] as const;
    });
  const scene = (variant: TimelineBaseProps['variant']) => (): React.JSX.Element => <Timeline items={ITEMS} variant={variant} animated={false} />;
  readsOnGrounds('Timeline', renderer, {
    detailed: { draw: scene('detailed'), words: () => [...words(), ...chips()], marks: () => [discs()[0]!, ...line(), ...toggles()], marksOnData: discs },
    compact: { draw: scene('compact'), words, marks: () => [discs()[0]!, ...line()], marksOnData: discs },
  });
  washesShowOnTints('Timeline', renderer, {
    draw: scene('detailed'),
    drawn: () => chips().map(([name, word]) => [name, word.parentElement!] as const),
    words: chips,
    under: () => [],
  });
}
