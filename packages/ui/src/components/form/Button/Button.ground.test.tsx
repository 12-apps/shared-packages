import type { ButtonBaseActions } from '@mui/material/ButtonBase/index.js';
import { act, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { emittedCss } from '../../layout/SettingCard/__tests__/emitted-css';
import { createTheme } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { createUiTheme } from '../../../tokens/theme';
import { Button } from './Button';
import { buttonGroundRing, groundColor } from './Button.ground.styles';
import { heldFocusRing } from './Button.held';
import type { ButtonProps } from './Button.types';

/** The web half of `ground` (FUT-7256): what a grounded button writes in the page. The ratios are `Button.ground.contrast.test.ts`. */

const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode: 'light' })));
const PULSATE = '.MuiTouchRipple-ripplePulsate';

const settle = async (): Promise<void> => {
  for (let i = 0; i < 3; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
};

/** Focus `b` the way the keyboard does: MUI's own `focusVisible` action, which starts the pulsate. */
const focusVisibly = async (props: Partial<ButtonProps>): Promise<HTMLElement> => {
  const action = React.createRef<ButtonBaseActions>();
  render(
    <Button dataTestId="b" action={action} {...props}>
      Iniciar
    </Button>,
  );
  act(() => action.current?.focusVisible());
  await waitFor(() => expect(screen.getByTestId('b')).toHaveClass('Mui-focusVisible'));
  await settle();
  return screen.getByTestId('b');
};

describe('Button on a soft ground (web)', () => {
  it('draws its hover only where a pointer hovers, and restates the rest look on a touch screen', () => {
    render(<Button variant="outline" ground="soft-success" dataTestId="b">Iniciar</Button>);
    const css = emittedCss(screen.getByTestId('b'));
    expect(css).toMatch(/@media \(hover: ?hover\)\{[^{]*:hover\{[^}]*background-color:rgba\(/u);
    expect(css).toMatch(/@media \(hover: ?none\)\{[^{]*:hover\{[^}]*background-color:transparent/u);
  });

  it('never hands `ground` to the element', () => {
    render(<Button variant="outline" ground="soft-warning" dataTestId="b">Iniciar</Button>);
    expect(screen.getByTestId('b')).not.toHaveAttribute('ground');
  });

  it('writes the same rules as before with no ground', () => {
    render(<Button variant="outline" dataTestId="b">Iniciar</Button>);
    expect(emittedCss(screen.getByTestId('b'))).not.toMatch(/@media \(hover: ?(hover|none)\)\{[^{]*:hover\{[^}]*border-color/u);
  });

  it('leaves a solid button as it was', () => {
    const { unmount } = render(<Button variant="solid" dataTestId="b">Estou indo</Button>);
    const plain = emittedCss(screen.getByTestId('b')).replace(/css-[a-z0-9]+-/gu, '');
    unmount();
    render(<Button variant="solid" ground="soft-success" dataTestId="b">Estou indo</Button>);
    expect(emittedCss(screen.getByTestId('b')).replace(/css-[a-z0-9]+-/gu, '')).toBe(plain);
  });

  it('rings in a halo of the ground, where the paper would draw a pale band', () => {
    const ground = groundColor(theme, 'soft-danger');
    const ring = buttonGroundRing(theme, 'outline', 'soft-danger')['&&:focus-visible'] as Record<string, string>;
    const paper = heldFocusRing(theme)['&&:focus-visible'] as Record<string, string>;
    expect(ring.boxShadow).toContain(ground);
    expect(ring.outline).toBe(paper.outline);
    expect(paper.boxShadow).toContain(theme.palette.background.paper);
    render(<Button variant="outline" ground="soft-danger" dataTestId="b">Cancelar</Button>);
    // The rendered button carries that ring: without the spread in `Button.tsx` the halo is the paper's.
    const rings = emittedCss(screen.getByTestId('b')).match(/:focus-visible[^{]*\{[^}]*\}/gu) ?? [];
    expect(rings.some((rule) => rule.replace(/\s/gu, '').includes(ground.replace(/\s/gu, '')))).toBe(true);
  });

  it('draws no ring of its own on a glass or a filled button', () => {
    expect(buttonGroundRing(theme, 'glass', 'soft-info')).toEqual({});
    expect(buttonGroundRing(theme, 'solid', 'soft-info')).toEqual({});
    expect(buttonGroundRing(theme, 'outline', undefined)).toEqual({});
  });

  it('keeps the disabled look', () => {
    render(
      <>
        <Button variant="outline" disabled dataTestId="plain">Atendido</Button>
        <Button variant="outline" disabled ground="soft-success" dataTestId="held">Atendido</Button>
        <Button variant="outline" ground="soft-success" dataTestId="live">Atendido</Button>
      </>,
    );
    const ink = (id: string): string => getComputedStyle(screen.getByTestId(id)).color;
    expect(ink('held')).toBe(ink('plain'));
    expect(ink('held')).not.toBe(ink('live'));
  });

  // The control: the same focus DOES pulsate with no ground, so the absence is the ground's.
  it('pulsates under the keyboard with no ground', async () => {
    const button = await focusVisibly({ variant: 'outline' });
    await waitFor(() => expect(button.querySelector(PULSATE)).not.toBeNull());
  });

  it.each(['outline', 'text', 'ghost'] as const)('a grounded %s button rings and does not pulsate', async (variant) => {
    const button = await focusVisibly({ variant, ground: 'soft-success' });
    await waitFor(() => expect(button.querySelector(PULSATE)).toBeNull());
  });
});
