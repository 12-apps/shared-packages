import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { RowButton } from './RowButton.native';

describe('RowButton cover (native)', () => {
  it('lays an empty button over the card, its words left readable beside it', () => {
    const onClick = vi.fn();
    render(
      <RowButton cover aria-label="Open parcel" onClick={onClick} testID="card" direction="row" gap={1}>
        <span>Leaves today</span>
      </RowButton>,
    );
    const button = screen.getByRole('button', { name: 'Open parcel' });
    expect(button).toHaveAttribute('data-testid', 'card');
    expect(button).toHaveStyle({ position: 'absolute', top: '0px', right: '0px', bottom: '0px', left: '0px', zIndex: '1' });
    const words = screen.getByText('Leaves today');
    expect(button).not.toContainElement(words);
    expect(words.closest('[aria-hidden]')).toBeNull();
    expect(words.parentElement).toHaveStyle({ flexDirection: 'row', gap: '8px' });
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('does nothing while disabled', () => {
    const onClick = vi.fn();
    render(<RowButton cover disabled aria-label="x" onClick={onClick} testID="off" />);
    fireEvent.click(screen.getByTestId('off'));
    expect(onClick).not.toHaveBeenCalled();
  });

  it('keeps one pressable around its words without cover', () => {
    render(<RowButton aria-label="x" onClick={() => {}}><span>Words</span></RowButton>);
    expect(screen.getByRole('button')).toContainElement(screen.getByText('Words'));
  });
});
