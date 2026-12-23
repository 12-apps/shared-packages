import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { HeaderButton } from '../HeaderButton';

afterEach(cleanup);

/** `Dialog.focus` reads this attribute on the control itself, so it has to reach the DOM button. */
describe('HeaderButton and data-panel-dismiss', () => {
  it('puts the mark on its button', () => {
    render(<HeaderButton text="Voltar" icon="<" data-panel-dismiss />);

    expect(screen.getByRole('button')).toHaveAttribute('data-panel-dismiss');
  });

  it('carries no mark unless asked, false included', () => {
    render(
      <>
        <HeaderButton text="Salvar" icon="+" />
        <HeaderButton text="Voltar" icon="<" data-panel-dismiss={false} />
      </>,
    );

    for (const button of screen.getAllByRole('button')) {
      expect(button).not.toHaveAttribute('data-panel-dismiss');
    }
  });
});
