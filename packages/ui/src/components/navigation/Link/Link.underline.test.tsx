import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Link } from './Link';
import { Button } from '../../form/Button/Button';

describe('Link underline (web)', () => {
  it('is underlined at rest, in the words\' own ink, only when asked', () => {
    render(
      <>
        <Link to="/x" underline dataTestId="lined">Pedido</Link>
        <Link to="/x" dataTestId="plain">Pedido</Link>
      </>,
    );
    const lined = getComputedStyle(screen.getByTestId('lined'));
    expect(lined.textDecorationLine || lined.textDecoration).toContain('underline');
    expect(lined.textDecorationColor.toLowerCase()).toBe('currentcolor');
    const plain = getComputedStyle(screen.getByTestId('plain'));
    expect(plain.textDecorationLine || plain.textDecoration).not.toContain('underline');
    expect(lined.color).toBe(plain.color);
    expect(screen.getByTestId('lined')).not.toHaveAttribute('underline');
  });
});

describe('Link appearance="button" label (web)', () => {
  it('centres every line, as a <button> does by itself', () => {
    render(
      <>
        <Link to="/x" appearance="button" dataTestId="go">Comprar na loja</Link>
        <Button dataTestId="start" labelAlign="start">Comprar na loja</Button>
      </>,
    );
    expect(screen.getByTestId('go').tagName).toBe('A');
    expect(screen.getByTestId('go')).toHaveStyle({ textAlign: 'center' });
    expect(screen.getByTestId('start')).toHaveStyle({ textAlign: 'start', justifyContent: 'flex-start' });
  });
});
