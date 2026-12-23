import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import type { PressableStateCallbackType } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

import { Button } from './Button.native';

/**
 * The caller's `style` as a function of the press state, as Pressable's own
 * (FUT-7869): it lands last, over the button's own paint, and follows the
 * press. A plain style still lands as before.
 */
describe('Button (native) style', () => {
  it('lands a plain style over its own paint', () => {
    render(
      <Button dataTestId="b" style={{ backgroundColor: '#123456' }}>
        Salvar
      </Button>,
    );
    expect(screen.getByTestId('b')).toHaveStyle({ backgroundColor: '#123456' });
  });

  it('reads a style function at rest and again while pressed', async () => {
    const style = vi.fn(({ pressed }: PressableStateCallbackType) => ({ backgroundColor: pressed ? '#222222' : '#111111' }));
    render(
      <Button dataTestId="b" style={style}>
        Salvar
      </Button>,
    );
    const button = screen.getByTestId('b');
    expect(button).toHaveStyle({ backgroundColor: '#111111' });
    expect(style).toHaveBeenCalledWith(expect.objectContaining({ pressed: false }));
    fireEvent.mouseDown(button);
    await waitFor(() => expect(button).toHaveStyle({ backgroundColor: '#222222' }));
  });
});
