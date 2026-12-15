import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { RowButton } from './RowButton';

describe('RowButton (web)', () => {
  it('is one button named by its label, laid out by the box props, its own chrome reset', () => {
    const onClick = vi.fn();
    render(
      <RowButton aria-label="Open printer" onClick={onClick} dataTestId="row" direction="row" gap={1} py={1.25} bordered="top">
        <span>Printer</span>
      </RowButton>,
    );
    const row = screen.getByRole('button', { name: 'Open printer' });
    expect(row).toHaveAttribute('type', 'button');
    expect(row).toHaveStyle({ display: 'flex', flexDirection: 'row', gap: '8px', paddingTop: '10px', borderTopWidth: '1px', textAlign: 'start' });
    fireEvent.click(screen.getByText('Printer'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('resets the button border and ground when the row sets none', () => {
    render(<RowButton aria-label="x" onClick={() => {}} dataTestId="plain" />);
    expect(screen.getByTestId('plain')).toHaveStyle({ backgroundColor: 'rgba(0, 0, 0, 0)', padding: '0px' });
  });

  it('does nothing while disabled', () => {
    const onClick = vi.fn();
    render(<RowButton aria-label="x" onClick={onClick} disabled dataTestId="off" />);
    fireEvent.click(screen.getByTestId('off'));
    expect(onClick).not.toHaveBeenCalled();
  });
});
