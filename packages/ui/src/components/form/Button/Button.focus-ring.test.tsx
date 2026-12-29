import type { ButtonBaseActions } from '@mui/material/ButtonBase/index.js';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { emittedCss } from '../../layout/SettingCard/__tests__/emitted-css';
import { Button } from './Button';
import type { ButtonVariant } from './Button.types';

const RING = /:focus-visible[^{]*\{[^}]*outline:[^;]*solid/;

describe('keyboard focus ring (FUT-5521, FUT-6374)', () => {
  it.each(['outline', 'text', 'ghost'] as const)('%s draws a :focus-visible ring', (variant) => {
    render(
      <Button variant={variant} dataTestId="b" ripple={false}>
        Voltar
      </Button>,
    );
    const css = emittedCss(screen.getByTestId('b'));
    expect(css).toMatch(RING);
    expect(css).toMatch(/:focus-visible[^{]*\{[^}]*box-shadow:/);
  });

  it('a neutral outline draws it too', () => {
    render(
      <Button variant="outline" color="neutral" dataTestId="b">
        Voltar
      </Button>,
    );
    expect(emittedCss(screen.getByTestId('b'))).toMatch(RING);
  });

  // FUT-6374: the pulsate was a solid button's only cue, and it washed the fill
  // under a white label from 5.04:1 to 3.26:1. It rings like the others now.
  it('a solid button draws a :focus-visible ring', () => {
    render(
      <Button variant="solid" dataTestId="b">
        Pesar
      </Button>,
    );
    const css = emittedCss(screen.getByTestId('b'));
    expect(css).toMatch(RING);
    expect(css).toMatch(/:focus-visible[^{]*\{[^}]*box-shadow:/);
  });

  // FUT-6374: a gradient fill washed the same way, from about 4.1:1 to 2.74:1.
  it('a gradient button draws a :focus-visible ring', () => {
    render(
      <Button variant="gradient" dataTestId="b">
        Pesar
      </Button>,
    );
    expect(emittedCss(screen.getByTestId('b'))).toMatch(RING);
  });

  it('a button with no variant is solid, so it rings too', () => {
    render(<Button dataTestId="b">Pesar</Button>);
    expect(emittedCss(screen.getByTestId('b'))).toMatch(RING);
  });

  // FUT-5466: a loading button keeps keyboard focus, so even a solid one draws the ring.
  it('a loading solid button draws a ring: it keeps keyboard focus now', () => {
    render(
      <Button variant="solid" dataTestId="b" loading>
        Salvar
      </Button>,
    );
    expect(emittedCss(screen.getByTestId('b'))).toMatch(RING);
  });
});

const PULSATE = '.MuiTouchRipple-ripplePulsate';

/**
 * MUI mounts its ripple lazily, then starts it once the mount promise settles:
 * flush the effects, that promise and the ripple's own render. No timer.
 */
const settle = async (): Promise<void> => {
  for (let i = 0; i < 3; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
};

/** Focus `b` the way the keyboard does: MUI's own `focusVisible` action, which starts the pulsate. */
const focusVisibly = async (variant: ButtonVariant): Promise<HTMLElement> => {
  const action = React.createRef<ButtonBaseActions>();
  render(
    <Button variant={variant} dataTestId="b" action={action}>
      Pesar
    </Button>,
  );
  act(() => action.current?.focusVisible());
  await waitFor(() => expect(screen.getByTestId('b')).toHaveClass('Mui-focusVisible'));
  await settle();
  return screen.getByTestId('b');
};

describe('the focus pulsate (FUT-6374)', () => {
  // The control: this focus DOES start MUI's pulsate on a variant that keeps it,
  // so the absence below is the variant's own, not a focus that never happened.
  it('a keyboard-focused glass button pulsates', async () => {
    const button = await focusVisibly('glass');
    await waitFor(() => expect(button.querySelector(PULSATE)).not.toBeNull());
  });

  // The ring is their cue; the pulsate only washed the ground toward the label.
  it.each(['outline', 'text', 'ghost'] as const)('a keyboard-focused %s button rings and does not', async (variant) => {
    const focused = await focusVisibly(variant);
    expect(emittedCss(focused)).toMatch(RING);
    await waitFor(() => expect(focused.querySelector(PULSATE)).toBeNull());
  });

  it('a keyboard-focused solid button does not', async () => {
    const button = await focusVisibly('solid');
    await waitFor(() => expect(button.querySelector(PULSATE)).toBeNull());
  });

  it('a keyboard-focused gradient button does not', async () => {
    const button = await focusVisibly('gradient');
    await waitFor(() => expect(button.querySelector(PULSATE)).toBeNull());
  });

  it.each(['solid', 'outline', 'text', 'ghost'] as const)('a %s button keeps its press ripple', async (variant) => {
    render(
      <Button variant={variant} dataTestId="b">
        Pesar
      </Button>,
    );
    const button = screen.getByTestId('b');
    fireEvent.mouseDown(button);
    await waitFor(() => expect(button.querySelector('.MuiTouchRipple-ripple')).not.toBeNull());
    await waitFor(() => expect(button.querySelector(PULSATE)).toBeNull());
  });
});
