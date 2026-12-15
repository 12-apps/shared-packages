import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { RowButton } from './RowButton.native';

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
});
