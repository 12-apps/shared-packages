import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { TargetCard, targetCardPressed } from './TargetCard.native';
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

  it('draws the card from the box props, and a primary border while pressed', () => {
    renderCard();
    expect(screen.getByTestId('card')).toHaveStyle({
      borderTopWidth: '1px', paddingTop: '16px', gap: '6px', borderTopLeftRadius: '12px',
    });
    // jsdom never holds a Pressable down, so the border is read from the function its style calls.
    const theme = createUiTheme();
    expect(targetCardPressed(theme, true)).toEqual({ borderColor: theme.palette.primary.main });
    expect(targetCardPressed(theme, false)).toBeNull();
  });

  it('takes a radius of the caller in place of its own corner', () => {
    render(<TargetCard heading="Printers" onClick={vi.fn()} testID="card" radius={4} />);
    expect(screen.getByTestId('card')).toHaveStyle({ borderTopLeftRadius: '4px' });
  });
});
