import { expect } from 'vitest';

import type { CardBaseProps } from '../Card.base';
import { resolveContrast } from '../../../../tokens/contrast.core';
import { fadedRatio } from '../../../../tokens/glass';
import { paintedOver, worstRatio } from '../../../../tokens/hold-contrast';
import { RAISED_PAPER_LIFT } from '../../../../tokens/raised-paper.core';
import type { UiTheme } from '../../../../tokens/theme';

/** The filled Boxes a Card stands in. */
export const IN_FILL = [{ bg: 'primary' }, { bg: 'danger', bgStep: 'solid' }] as const;

/** The Cards the fill around shows through: a section's wash, and a loading Card, which is faint. */
export const SEEN_THROUGH: readonly Partial<CardBaseProps>[] = [
  { variant: 'section', interactive: true },
  { variant: 'section', loading: true },
  { glow: true, loading: true },
  { variant: 'outlined', loading: true },
];

/** What a Card paints: its words, each ground it may have, and how opaque it is. */
interface Painted {
  ink: string;
  grounds: readonly string[];
  opacity: number;
}

/** The words of a Card in a `fill` read at the theme's number on all it paints, or as well as any ink does on the bare fill. */
export const expectCardRead = (theme: UiTheme, fill: string, { ink, grounds, opacity }: Painted): void => {
  const { text } = resolveContrast(theme.contrast);
  const asked = Math.min(text, Math.max(...['#ffffff', '#000000'].map((own) => worstRatio(own, [fill], text))));
  const lift = theme.mode === 'dark' ? RAISED_PAPER_LIFT : ['rgba(0, 0, 0, 0)'];
  for (const color of paintedOver(lift, paintedOver(grounds, [fill]))) {
    expect(fadedRatio([fill], ink, { color, share: opacity }, text), `${ink} on ${color} at ${opacity}, over ${fill}`).toBeGreaterThanOrEqual(asked);
  }
};
