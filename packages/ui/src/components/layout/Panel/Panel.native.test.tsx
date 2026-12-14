import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Panel } from './Panel.native';

describe('Panel (native)', () => {
  it('runs onSubmit from the submit, under the web ids', () => {
    const onSubmit = vi.fn();
    render(
      <Panel title="Caixa" hint="dica" aside="campo" dataTestId="p" submit={{ label: 'Usar' }} onSubmit={onSubmit}>
        corpo
      </Panel>,
    );
    expect(screen.getByTestId('p-hint')).toHaveTextContent('dica');
    expect(screen.getByTestId('p-body')).toHaveTextContent('corpo');
    expect(screen.getByTestId('p-aside')).toHaveTextContent('campo');
    fireEvent.click(screen.getByTestId('p-submit'));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('holds a disabled submit', () => {
    const onSubmit = vi.fn();
    render(<Panel title="Caixa" dataTestId="p" submit={{ label: 'Usar', disabled: true }} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByTestId('p-submit'));
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
