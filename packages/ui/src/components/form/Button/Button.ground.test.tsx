import type { ButtonBaseActions } from '@mui/material/ButtonBase/index.js';
import { act, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { emittedCss } from '../../layout/SettingCard/__tests__/emitted-css';
import { createTheme, ThemeProvider } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { resolveContrast } from '../../../tokens/contrast.core';
import { worstRatio } from '../../../tokens/hold-contrast';
import { createUiTheme } from '../../../tokens/theme';
import { softGround } from '../../../button-extras';
import { Button } from './Button';
import { glowOnGround } from './Button.ground';
import { buttonGroundRing, groundColor, groundedPaint } from './Button.ground.styles';
import { getColorFromTheme } from './Button.styles';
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
    render(<Button variant="outline" ground={softGround('soft-success')} dataTestId="b">Iniciar</Button>);
    const css = emittedCss(screen.getByTestId('b'));
    expect(css).toMatch(/@media \(hover: ?hover\)\{[^{]*:hover\{[^}]*background-color:rgba\(/u);
    expect(css).toMatch(/@media \(hover: ?none\)\{[^{]*:hover\{[^}]*background-color:transparent/u);
  });

  it('keeps the progress look under the pointer: written after the ground, whose hover weighs the same', () => {
    render(
      <Button variant="outline" ground={softGround('soft-success')} progress={{ label: 'Enviando', fraction: 0.4 }} dataTestId="b">
        Enviar
      </Button>,
    );
    const css = emittedCss(screen.getByTestId('b'));
    const groundHover = css.lastIndexOf('@media (hover:');
    expect(groundHover).toBeGreaterThan(-1);
    expect(css.lastIndexOf('cursor:progress')).toBeGreaterThan(groundHover);
  });

  it('never hands `ground` to the element', () => {
    render(<Button variant="outline" ground={softGround('soft-warning')} dataTestId="b">Iniciar</Button>);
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
    render(<Button variant="solid" ground={softGround('soft-success')} dataTestId="b">Estou indo</Button>);
    expect(emittedCss(screen.getByTestId('b')).replace(/css-[a-z0-9]+-/gu, '')).toBe(plain);
  });

  it('rings in a halo of the ground, where the paper would draw a pale band', () => {
    const ground = groundColor(theme, 'soft-danger');
    const ring = buttonGroundRing(theme, 'outline', 'soft-danger')['&&:focus-visible'] as Record<string, string>;
    const paper = heldFocusRing(theme)['&&:focus-visible'] as Record<string, string>;
    expect(ring.boxShadow).toContain(ground);
    expect(ring.outline).toBe(paper.outline);
    expect(paper.boxShadow).toContain(theme.palette.background.paper);
    render(<Button variant="outline" ground={softGround('soft-danger')} dataTestId="b">Cancelar</Button>);
    // The rendered button carries that ring: without the spread in `Button.tsx` the halo is the paper's.
    const rings = emittedCss(screen.getByTestId('b')).match(/:focus-visible[^{]*\{[^}]*\}/gu) ?? [];
    expect(rings.some((rule) => rule.replace(/\s/gu, '').includes(ground.replace(/\s/gu, '')))).toBe(true);
  });

  it('keeps the wash of an active text button after a tap: its rule follows the touch :hover', () => {
    render(<Button variant="text" active ground={softGround('soft-success')} dataTestId="b">Iniciar</Button>);
    const css = emittedCss(screen.getByTestId('b')).replace(/\s/gu, '');
    const touch = css.slice(css.lastIndexOf('@media(hover:none){'));
    const rest = touch.search(/:hover\{[^}]*background-color:transparent/u);
    const active = touch.search(/\.active:hover\{[^}]*background-color:rgba\([^)]*,0?\.1\)/u);
    expect(rest).toBeGreaterThan(-1);
    expect(active).toBeGreaterThan(rest);
  });

  it('lays its press as one light wash, where MUI lays the label\'s ink at 30%', () => {
    render(<Button variant="outline" ground={softGround('soft-success')} dataTestId="b">Iniciar</Button>);
    expect(emittedCss(screen.getByTestId('b')).replace(/\s/gu, '')).toMatch(/\.MuiTouchRipple-ripple\{color:rgba\([^)]*,0\.33/u);
  });

  it('filters its glow by the factor held on the ground', () => {
    const palette = getColorFromTheme(theme, 'warning');
    const paint = groundedPaint(theme, 'outline', palette, 'warning', 'soft-danger');
    if (paint === null) throw new Error('the ground changed nothing');
    const factor = glowOnGround(1.1, paint);
    expect(factor).toBeLessThan(1.1);
    render(
      <ThemeProvider theme={theme}>
        <Button variant="outline" color="warning" glow ground={softGround('soft-danger')} dataTestId="b">Conta</Button>
      </ThemeProvider>,
    );
    expect(emittedCss(screen.getByTestId('b'))).toMatch(new RegExp(`:hover\\{[^}]*filter: ?brightness\\(${factor}\\)`, 'u'));
  });

  it('draws no ring of its own on a filled button, or with no ground', () => {
    expect(buttonGroundRing(theme, 'solid', 'soft-info')).toEqual({});
    expect(buttonGroundRing(theme, 'outline', undefined)).toEqual({});
  });

  it('takes the value alone: the name as a string is a type error, where the value is none', () => {
    // @ts-expect-error a bare name carries no maths: `ground={softGround('soft-success')}`
    const named: ButtonProps = { ground: 'soft-success' };
    const valued: ButtonProps = { ground: softGround('soft-success') };
    // @ts-expect-error only the four soft grounds have a value
    softGround('honeydew');
    expect([typeof named.ground, typeof valued.ground]).toEqual(['string', 'function']);
  });

  it('keeps a disabled label quiet: inside the range of the theme on that ground, and never the live ink', () => {
    render(
      <>
        <Button variant="outline" disabled ground={softGround('soft-success')} dataTestId="held">Atendido</Button>
        <Button variant="outline" ground={softGround('soft-success')} dataTestId="live">Atendido</Button>
      </>,
    );
    const ink = (id: string): string => getComputedStyle(screen.getByTestId(id)).color;
    const { min, max } = resolveContrast(theme.contrast).disabledLabel;
    const ratio = worstRatio(ink('held'), [groundColor(theme, 'soft-success')], 0);
    expect(ratio).toBeGreaterThanOrEqual(min);
    expect(ratio).toBeLessThanOrEqual(max);
    expect(ink('held')).not.toBe(ink('live'));
  });

  // The control: the same focus DOES pulsate a glass button with no ground, so the absence is the ground's.
  it('rings under the keyboard with no ground too', async () => {
    const button = await focusVisibly({ variant: 'glass' });
    expect(emittedCss(button)).toMatch(/:focus-visible[^{]*\{[^}]*outline: ?[\d.]+rem solid/u);
    await waitFor(() => expect(button.querySelector(PULSATE)).toBeNull());
  });

  it.each(['outline', 'text', 'ghost', 'glass'] as const)('a grounded %s button rings and does not pulsate', async (variant) => {
    const button = await focusVisibly({ variant, ground: softGround('soft-success') });
    expect(emittedCss(button)).toMatch(/:focus-visible[^{]*\{[^}]*outline: ?[\d.]+rem solid/u);
    await waitFor(() => expect(button.querySelector(PULSATE)).toBeNull());
  });
});

describe('Button on a ground that cannot be measured (web)', () => {
  const hostTheme = createTheme({ ...muiThemeOptionsFrom(createUiTheme({ mode: 'light' })), uiSoftSignal: { success: 'var(--soft-success)' } });
  const grounded = (props: Partial<ButtonProps> = {}): React.ReactElement => (
    <ThemeProvider theme={hostTheme}>
      <Button variant="outline" ground={softGround('soft-success')} {...props}>Iniciar</Button>
    </ThemeProvider>
  );

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('says so once in development, naming the value', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { rerender } = render(grounded());
    rerender(grounded({ color: 'success' }));
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toContain('var(--soft-success)');
  });

  it('says nothing in production, for a solid button, or on a ground it can measure', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(grounded({ variant: 'solid' }));
    render(grounded({ ground: softGround('soft-info') }));
    vi.stubEnv('NODE_ENV', 'production');
    render(grounded());
    expect(warn).not.toHaveBeenCalled();
  });
});
