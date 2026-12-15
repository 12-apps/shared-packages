import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { RowButton, rowPressWash } from './RowButton.native';
import { createUiTheme } from '../../../tokens/theme';

describe('RowButton (native)', () => {
  it('is a pressable named by its label, laid out by the box props', () => {
    const onClick = vi.fn();
    render(
      <RowButton aria-label="Open printer" onClick={onClick} testID="row" direction="row" gap={1} py={1.25} bordered="top">
        <span>Printer</span>
      </RowButton>,
    );
    const row = screen.getByRole('button', { name: 'Open printer' });
    expect(row).toHaveStyle({ flexDirection: 'row', gap: '8px', paddingTop: '10px', borderTopWidth: '1px' });
    fireEvent.click(row);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('is announced as disabled and does nothing then', () => {
    const onClick = vi.fn();
    render(<RowButton aria-label="x" onClick={onClick} disabled testID="off" />);
    const row = screen.getByTestId('off');
    expect(row).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(row);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('says aria-pressed as a toggle, and draws no pressed wash when plain', () => {
    render(
      <>
        <RowButton aria-label="Item 1" onClick={() => {}} pressed plain bg="paper" testID="card" />
        <RowButton aria-label="Item 2" onClick={() => {}} pressed={false} testID="off" />
      </>,
    );
    const card = screen.getByTestId('card');
    expect(card).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('off')).toHaveAttribute('aria-pressed', 'false');
    // jsdom never holds a Pressable down, so the wash is read from the function its style calls.
    const theme = createUiTheme();
    expect(rowPressWash(theme, true, false, false)).toEqual({ backgroundColor: theme.palette.action.hover });
    expect(rowPressWash(theme, true, false, true)).toBeNull();
    expect(rowPressWash(theme, true, true, false)).toBeNull();
  });

  // Round 1 B2: React Native reads no aria-pressed, so a device hears the state from aria-selected.
  it('says a pressed row is selected, the state React Native reads on a device', () => {
    render(
      <>
        <RowButton aria-label="On" onClick={() => {}} pressed testID="on" />
        <RowButton aria-label="Off" onClick={() => {}} pressed={false} testID="off" />
        <RowButton aria-label="Plain row" onClick={() => {}} testID="row" />
      </>,
    );
    expect(screen.getByTestId('on')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('off')).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByTestId('row')).not.toHaveAttribute('aria-selected');
  });
});
