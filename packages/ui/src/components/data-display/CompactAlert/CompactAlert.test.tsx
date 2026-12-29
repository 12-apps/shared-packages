import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { CompactAlert } from './CompactAlert';
import { Alert } from '../Alert';

const draw = (ui: React.ReactElement, fieldHeight?: number): HTMLElement => {
  render(<ThemeProvider theme={createTheme({ fieldHeight })}>{ui}</ThemeProvider>);
  return screen.getByTestId('alert');
};
const closeOf = (alert: HTMLElement): CSSStyleDeclaration =>
  getComputedStyle(alert.querySelector('.MuiAlert-action .MuiIconButton-root') as Element);

describe('CompactAlert (web)', () => {
  it('gives the close button the field height both ways', () => {
    expect(closeOf(draw(<CompactAlert closable closeLabel="Close" description="x" />))).toMatchObject({ minWidth: '2.5rem', minHeight: '2.5rem' });
  });

  it('follows the field height a host gives its theme', () => {
    expect(closeOf(draw(<CompactAlert closable closeLabel="Close" description="x" />, 3.5))).toMatchObject({ minHeight: '3.5rem' });
  });

  it('has less room around its words than an Alert, which keeps its own', () => {
    expect(getComputedStyle(draw(<CompactAlert description="x" />))).toMatchObject({ paddingTop: '8px', paddingLeft: '12px' });
    render(<Alert description="x" dataTestId="usual" />);
    expect(getComputedStyle(screen.getByTestId('usual')).paddingTop).not.toBe('8px');
  });

  it("lets the caller's sx have the last word", () => {
    expect(getComputedStyle(draw(<CompactAlert description="x" sx={{ py: 3 }} />))).toMatchObject({ paddingTop: '24px', paddingLeft: '12px' });
  });

  it('closes, and hands its ref on, as an Alert does', async () => {
    const onClose = vi.fn();
    const ref = React.createRef<HTMLDivElement>();
    draw(<CompactAlert ref={ref} closable closeLabel="Close" onClose={onClose} description="x" />);
    expect(ref.current).toBeInstanceOf(HTMLDivElement);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });
});
