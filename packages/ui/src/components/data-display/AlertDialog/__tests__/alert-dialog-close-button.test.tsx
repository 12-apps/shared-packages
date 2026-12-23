/** `showCloseButton={false}`: no corner X, and the title takes its room (FUT-7233). */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AlertDialog } from '../AlertDialog';

afterEach(cleanup);

describe('AlertDialog showCloseButton', () => {
  it('draws the X by default, and keeps the title clear of it', () => {
    render(<AlertDialog open title="Sair sem enviar?" data-testid="ask" />);
    expect(screen.getByTestId('ask-close-button')).toBeInTheDocument();
    expect(getComputedStyle(screen.getByTestId('ask-title')).paddingRight).toBe('48px');
  });

  it('leaves the X out and gives its room to the title', async () => {
    const { rerender } = render(<AlertDialog open title="Sair sem enviar?" data-testid="ask" />);
    expect(screen.getByTestId('ask-close-button')).toBeInTheDocument();
    rerender(<AlertDialog open title="Sair sem enviar?" showCloseButton={false} data-testid="ask" />);
    await waitFor(() => expect(screen.queryByTestId('ask-close-button')).not.toBeInTheDocument());
    expect(getComputedStyle(screen.getByTestId('ask-title')).paddingRight).toBe('24px');
  });

  it('still leaves by Escape, through onClose alone', () => {
    const onClose = vi.fn();
    const onCancel = vi.fn();
    render(
      <AlertDialog
        open
        title="Sair sem enviar?"
        showCloseButton={false}
        onClose={onClose}
        onCancel={onCancel}
        data-testid="ask"
      />,
    );
    fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
  });
});
