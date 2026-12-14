import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Banner } from './Banner';

/**
 * FUT-6973, found by FUT-6845 at 390px: the X came before the sentence, the
 * controls were under 40px, and the action labels were uppercased. jsdom
 * evaluates no media query, so the order is asserted where it now lives: the
 * DOM, with no `order` declaration left to reshuffle it on a phone.
 */
function renderBanner() {
  return render(
    <Banner
      variant="info"
      title="Você veio de Aparelhos"
      description="Termine aqui e volte."
      dismissible
      dismissLabel="Fechar"
      actions={[{ label: 'Voltar para Aparelhos', onClick: vi.fn(), variant: 'primary' }]}
      data-testid="return"
    />,
  );
}

describe('Banner layout (web)', () => {
  it('orders the parts sentence, action, X in the DOM, with the icon riding with the sentence', () => {
    renderBanner();
    const root = screen.getByTestId('return');
    const main = root.querySelector('.banner-main');
    const trailing = root.querySelector('.banner-trailing');
    expect(main?.contains(screen.getByTestId('return-icon'))).toBe(true);
    expect(main?.contains(screen.getByTestId('return-title'))).toBe(true);
    const action = screen.getByTestId('return-action');
    const close = screen.getByTestId('return-close');
    expect(main?.compareDocumentPosition(action) ?? 0).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(action.compareDocumentPosition(close)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(trailing?.contains(close)).toBe(true);
  });

  it('declares no flex order anywhere, so no width can reshuffle the parts', () => {
    renderBanner();
    const css = [...document.querySelectorAll('style')].map((tag) => tag.textContent ?? '').join('\n');
    expect(css).toContain('banner-trailing');
    expect(css).not.toMatch(/(^|[;{\s])order:/);
  });

  it('draws every control at least 40px tall, and the X 40px wide', () => {
    renderBanner();
    expect(screen.getByTestId('return-action')).toHaveStyle({ minHeight: '2.5rem' });
    expect(screen.getByTestId('return-close')).toHaveStyle({ width: '2.5rem', height: '2.5rem' });
  });

  it('writes an action label as the caller wrote it', () => {
    renderBanner();
    const action = screen.getByRole('button', { name: 'Voltar para Aparelhos' });
    expect(action).toHaveStyle({ textTransform: 'none' });
  });

  it('takes the test id under any of its three spellings', () => {
    render(<Banner title="a" dismissLabel="x" dataTestId="camel" />);
    render(<Banner title="b" dismissLabel="x" testID="native" />);
    expect(screen.getByTestId('camel-title')).toHaveTextContent('a');
    expect(screen.getByTestId('native-title')).toHaveTextContent('b');
  });
});
