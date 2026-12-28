import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import type { View } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

import { TargetCard } from './TargetCard.native';
import { createUiTheme } from '../../../tokens/theme';
import { Text } from '../../typography/Text/Text.native';

function renderCard(onClick: () => void = vi.fn()): void {
  render(
    <TargetCard heading="Printers" onClick={onClick} testID="card" icon={<Text>*</Text>}>
      <Text>Two connected</Text>
    </TargetCard>,
  );
}

describe('TargetCard (native)', () => {
  it('is one pressable named by the heading, the rest read after it and the icon not at all', () => {
    renderCard();
    expect(screen.getAllByRole('button')).toHaveLength(1);
    const card = screen.getByRole('button', { name: /^Printers ?Two connected$/ });
    expect(card).toHaveAttribute('data-testid', 'card');
    expect(card).not.toHaveAttribute('aria-label');
    expect(screen.getByText('*').closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it('runs onClick once for a press anywhere on it', () => {
    const onClick = vi.fn();
    renderCard(onClick);
    fireEvent.click(screen.getByText('Two connected'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('draws the card from the box props, and a primary border only while pressed', () => {
    vi.useFakeTimers();
    renderCard();
    const card = screen.getByTestId('card');
    expect(card).toHaveStyle({
      borderTopWidth: '1px', paddingTop: '16px', gap: '6px', borderTopLeftRadius: '12px',
    });
    const theme = createUiTheme();
    const primary = { borderTopColor: theme.palette.primary.main };
    expect(card).not.toHaveStyle(primary);
    // Enter holds a Pressable down until its key comes up.
    act(() => {
      fireEvent.keyDown(card, { key: 'Enter' });
      vi.advanceTimersByTime(100);
    });
    expect(card).toHaveStyle(primary);
    act(() => {
      fireEvent.keyUp(card, { key: 'Enter' });
      vi.advanceTimersByTime(200);
    });
    expect(card).not.toHaveStyle(primary);
    vi.useRealTimers();
  });

  it('hands the pressable to ref', () => {
    const ref = React.createRef<View>();
    render(<TargetCard ref={ref} heading="Printers" onClick={vi.fn()} testID="card" />);
    expect(ref.current).toBe(screen.getByTestId('card'));
  });

  it('takes a radius of the caller in place of its own corner', () => {
    render(<TargetCard heading="Printers" onClick={vi.fn()} testID="card" radius={4} />);
    expect(screen.getByTestId('card')).toHaveStyle({ borderTopLeftRadius: '4px' });
  });
});

/**
 * Compiled by `pnpm check-types`: the card draws no Android elevation, so it takes none (FUT-8111).
 */
export function refused(): React.ReactElement {
  return (
    // @ts-expect-error `androidElevation` is a `Box`'s, not a card's
    <TargetCard heading="x" onClick={() => undefined} androidElevation={8} />
  );
}
