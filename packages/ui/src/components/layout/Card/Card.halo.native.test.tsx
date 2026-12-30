/**
 * The native card's halo. The ring itself is `Box`'s, tested there; here it is
 * where the card puts it, held still as for a person who asked for less motion.
 */
import { act, render, screen } from '@testing-library/react';
import { AccessibilityInfo } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Card } from './Card.native';
import type { CardProps } from './Card.types.native';
import { breathingHalo } from '../../../box-extras/index.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';

const { palette } = createUiTheme();
const halo = breathingHalo('danger');
const show = async (props: Partial<CardProps> = {}) => {
  render(<UiProvider><Card halo={halo} {...props} dataTestId="card">words</Card></UiProvider>);
  await act(async () => {});
};
const asCss = (color: string): string => Object.assign(document.createElement('i').style, { color }).color;
const styleOf = (id = 'card') => getComputedStyle(screen.getByTestId(id));

beforeEach(() => {
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('Card (native): halo', () => {
  it('draws no ring and still clips when it is left out', async () => {
    await show({ halo: undefined });
    expect(screen.queryAllByTestId('card-halo')).toHaveLength(0);
    expect(styleOf().overflowX).toBe('hidden');
  });

  it('is a ring outside the card\'s border, around its corner, that the card does not clip', async () => {
    await show({ variant: 'outlined' });
    const ring = styleOf('card-halo');
    expect(screen.getByTestId('card-halo').parentElement).toBe(screen.getByTestId('card'));
    expect([ring.top, ring.left]).toEqual(['-4px', '-4px']);
    expect(Number.parseFloat(ring.borderTopLeftRadius)).toBe(Number.parseFloat(styleOf().borderTopLeftRadius) + 3);
    expect(ring.borderTopColor).toBe(asCss(palette.danger.main));
    expect(styleOf().overflowX).toBe('visible');
  });

  it('gives the border its colour, at its own width', async () => {
    await show({ variant: 'outlined' });
    expect(styleOf().borderTopColor).toBe(asCss(palette.danger.main));
    expect(styleOf().borderTopWidth).toBe('1px');
  });

  it('wins over an accent\'s edge, whose width stays', async () => {
    await show({ accent: 'info' });
    expect(styleOf().borderLeftColor).toBe(asCss(palette.danger.main));
    expect(styleOf().borderLeftWidth).toBe('4px');
    expect(styleOf('card-halo').left).toBe('-7px');
  });

  it('wins over the strip a dashed accent draws its edge with', async () => {
    await show({ accent: 'info', dashed: true });
    expect(styleOf('card-accent-edge').backgroundColor).toBe(asCss(palette.danger.main));
  });

  it('is drawn on a card that is pressed too', async () => {
    await show({ variant: 'outlined', onPress: () => {} });
    expect(screen.getByTestId('card-halo')).toBeInTheDocument();
    expect(styleOf().borderTopColor).toBe(asCss(palette.danger.main));
  });
});
