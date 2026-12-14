import { fireEvent, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Panel } from './Panel';

describe('Panel (web)', () => {
  it('is a form when it has onSubmit, so Enter in a field runs the submit once', () => {
    const onSubmit = vi.fn();
    render(
      <Panel title="Caixa" dataTestId="p" submit={{ label: 'Usar' }} onSubmit={onSubmit}>
        <input aria-label="nome" />
      </Panel>,
    );
    const form = screen.getByTestId('p');
    expect(form.tagName).toBe('FORM');
    expect(form).toHaveAttribute('novalidate');
    expect(screen.getByTestId('p-submit')).toHaveAttribute('type', 'submit');
    fireEvent.submit(form);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('is a section without onSubmit, with its parts under derived ids', () => {
    const back = vi.fn();
    render(
      <Panel title="Caixa" hint="dica" aside="campo" actions={[{ label: 'Voltar', onClick: back }]} dataTestId="p">
        corpo
      </Panel>,
    );
    expect(screen.getByTestId('p').tagName).toBe('SECTION');
    expect(screen.getByTestId('p-hint')).toHaveTextContent('dica');
    expect(screen.getByTestId('p-body')).toHaveTextContent('corpo');
    expect(screen.getByTestId('p-aside')).toHaveTextContent('campo');
    expect(screen.getByTestId('p-footer')).toHaveTextContent('Voltar');
    expect(screen.getByTestId('p-action-0')).toHaveAttribute('type', 'button');
    fireEvent.click(screen.getByTestId('p-action-0'));
    expect(back).toHaveBeenCalledTimes(1);
    expect(within(screen.getByTestId('p-footer')).getAllByRole('button')).toHaveLength(1);
  });

  it('draws no footer with neither actions nor a submit: the header and the body only', () => {
    render(<Panel title="Caixa" dataTestId="p" />);
    expect(screen.getByTestId('p').children).toHaveLength(2);
    expect(screen.getByTestId('p').lastElementChild).toBe(screen.getByTestId('p-body'));
  });
});
