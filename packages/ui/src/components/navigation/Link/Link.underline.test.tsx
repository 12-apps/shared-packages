import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Link } from './Link';
import { UiProvider } from '../../../provider';
import { expectHeldFrom } from '../../../tokens/__tests__/held-from';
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
    expect(screen.getByTestId('lined')).not.toHaveAttribute('underline');
  });
});

describe('Link underline ink (web)', () => {
  // The paper under a table row's hover tint: 4% black in light, 8% white in dark, where the
  // table's paper is also lifted by MUI's 5% white. Drawn in a browser it is rgb(47, 47, 47).
  it.each([['light', ['#f5f5f5']], ['dark', ['#252525', '#2f2f2f', '#303030']]] as const)('reads on a row under the mouse, %s', (mode, tinted) => {
    render(
      <UiProvider theme={{ mode }}>
        <Link to="/x" underline dataTestId="lined">Pedido</Link>
        <Link to="/x" dataTestId="plain">Pedido</Link>
      </UiProvider>,
    );
    expectHeldFrom(getComputedStyle(screen.getByTestId('lined')).color, getComputedStyle(screen.getByTestId('plain')).color, tinted);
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
