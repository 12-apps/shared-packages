import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { ConfirmAction } from './ConfirmAction.native';
import type { ConfirmActionCopy } from '../../../copy';

const COPY: ConfirmActionCopy = {
  cancel: 'Cancelar',
  defaultError: 'Não deu certo.',
  irreversible: 'Não dá para desfazer.',
  typeToConfirm: (word: string) => `Digite ${word} para confirmar`,
};

function Guarded({ onConfirm, typeToConfirm }: { onConfirm: () => void | Promise<unknown>; typeToConfirm?: string }) {
  return (
    <ConfirmAction
      title="Assumir o Caixa 2?"
      entityName="Caixa 2"
      confirmText="Assumir"
      cancelText="Voltar"
      errorText="Não deu para assumir."
      copy={COPY}
      typeToConfirm={typeToConfirm}
      dataTestId="register-take-over"
      onConfirm={onConfirm}
    >
      {(request) => (
        <button type="button" onClick={request}>
          trigger
        </button>
      )}
    </ConfirmAction>
  );
}

describe('ConfirmAction (native)', () => {
  it('runs nothing until the operator confirms, and runs the action once on confirm', async () => {
    const onConfirm = vi.fn();
    render(<Guarded onConfirm={onConfirm} />);
    fireEvent.click(screen.getByText('trigger'));
    expect(screen.getByText('Assumir o Caixa 2?')).toBeInTheDocument();
    expect(screen.getByTestId('register-take-over-description')).toHaveTextContent('Caixa 2');
    expect(onConfirm).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByTestId('register-take-over-confirm-button'));
    });
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('dismisses on Cancel without running the action', async () => {
    const onConfirm = vi.fn();
    render(<Guarded onConfirm={onConfirm} />);
    fireEvent.click(screen.getByText('trigger'));
    expect(screen.getByText('Assumir o Caixa 2?')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('register-take-over-cancel-button'));
    expect(onConfirm).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByText('Assumir o Caixa 2?')).not.toBeInTheDocument());
  });

  it('keeps the dialog open with the failure when the action rejects', async () => {
    render(<Guarded onConfirm={() => Promise.reject(new Error('Caixa ocupado'))} />);
    fireEvent.click(screen.getByText('trigger'));
    await act(async () => {
      fireEvent.click(screen.getByTestId('register-take-over-confirm-button'));
    });
    expect(screen.getByTestId('register-take-over-error')).toHaveTextContent('Caixa ocupado');
    expect(screen.getByText('Assumir o Caixa 2?')).toBeInTheDocument();
  });

  it('holds the confirm button until the exact word is typed', () => {
    render(<Guarded onConfirm={vi.fn()} typeToConfirm="ASSUMIR" />);
    fireEvent.click(screen.getByText('trigger'));
    const confirm = screen.getByTestId('register-take-over-confirm-button');
    expect(confirm).toHaveAttribute('aria-disabled', 'true');
    fireEvent.change(screen.getByTestId('register-take-over-type-to-confirm'), { target: { value: 'ASSUMIR' } });
    expect(screen.getByTestId('register-take-over-confirm-button')).not.toHaveAttribute('aria-disabled', 'true');
  });
});
