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

describe('RowButton (native): its name (FUT-7256)', () => {
  it('is named by its content when it has no aria-label, and writes no attribute', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(
      <RowButton onClick={() => {}} testID="table">
        <span>Mesa 4</span> <span>Livre</span>
      </RowButton>,
    );
    const row = screen.getByRole('button', { name: 'Mesa 4 Livre' });
    expect(row).toBe(screen.getByTestId('table'));
    expect(row).not.toHaveAttribute('aria-label');
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('keeps an aria-label over its content', () => {
    render(<RowButton aria-label="Open Mesa 4" onClick={() => {}}><span>Mesa 4</span></RowButton>);
    expect(screen.getByRole('button', { name: 'Open Mesa 4' })).toHaveAttribute('aria-label', 'Open Mesa 4');
  });

  it('warns in development for a row with neither a label nor content', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(<RowButton onClick={() => {}} testID="empty" />);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toContain('leaves the button unnamed');
    warn.mockRestore();
  });

  it('says nothing in production for an unnamed row', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(<RowButton onClick={() => {}} testID="empty" />);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
    vi.unstubAllEnvs();
  });
});
