import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { softGround } from '../../../button-extras/index.native';
import type { SoftGroundName } from './Button.base';
import { paintOnGround } from './Button.ground';
import { inkOn } from './Button.hover';
import { BUTTON_WASH_ALPHA, buttonPalette } from './Button.metrics';
import { Button, paintFor } from './Button.native';
import { paintOnSoftGround, unmeasuredOnSoftGround } from './Button.native.ground';
import { background } from '../../layout/Box/box-colors';
import { UiProvider } from '../../../provider/UiProvider.native';
import { ABSOLUTE_INK } from '../../../tokens/absolute-ink.core';
import { decomposeColor } from '../../../tokens/color';
import { resolveFieldEdge } from '../../../tokens/field-edge.core';
import { createUiTheme } from '../../../tokens/theme';
import { useUnmeasuredGroundWarning } from './Button.ground.warning';

/** The native half of `ground` (FUT-7256): one label ink for rest and pressed, an outline's edge in both. */

const COLORS = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;
const VARIANTS = ['outline', 'text', 'ghost', 'glass'] as const;
const GROUNDS: SoftGroundName[] = ['soft-success', 'soft-warning', 'soft-danger', 'soft-info'];

const luminance = (color: string): number => {
  const [r = 0, g = 0, b = 0] = decomposeColor(color).values.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** WCAG ratio, unrounded (MUI's rounds the luminance). */
const ratio = (ink: unknown, surface: string): number => {
  const [light = 0, dark = 0] = [luminance(inkOn(String(ink), surface)), luminance(surface)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
};
const over = (fill: unknown, ground: string): string => (fill === undefined || fill === 'transparent' ? ground : inkOn(String(fill), ground));

describe.each(['light', 'dark'] as const)('Button on a soft ground (native), %s theme', (mode) => {
  const theme = createUiTheme({ mode });

  describe.each(GROUNDS)('ground %s', (ground) => {
    const fill = background(theme, ground);
    const paints = (variant: (typeof VARIANTS)[number] | 'solid' | 'gradient', color: (typeof COLORS)[number], active = false) => {
      const palette = buttonPalette(theme, color);
      const own = paintFor(theme, variant, color, palette, active);
      return { own, held: paintOnSoftGround(theme, variant, color === 'neutral', palette, own, ground) };
    };

    it('a neutral outline rests on the field border of its ground, not of the page', () => {
      const { own, held } = paints('outline', 'neutral');
      const ink = theme.palette.text.primary;
      const from = (edge: string): string | undefined => paintOnGround({ ground: fill, ink: String(own.label.color), tint: ink, litAlpha: BUTTON_WASH_ALPHA, edge }, ABSOLUTE_INK).edge;
      expect(held.container.borderColor).toBe(from(resolveFieldEdge(theme.palette.divider, fill)));
      expect(held.container.borderColor).not.toBe(from(String(own.container.borderColor)));
    });

    it.each(VARIANTS.flatMap((variant) => COLORS.map((color) => [variant, color] as const)))('%s %s: one label ink makes 4.5:1 at rest and pressed', (variant, color) => {
      const { held } = paints(variant, color);
      const rest = over(held.container.backgroundColor, fill);
      const pressed = over(held.pressed.backgroundColor, fill);
      expect(ratio(held.label.color, rest), `rest on ${rest}`).toBeGreaterThanOrEqual(4.5);
      expect(ratio(held.label.color, pressed), `pressed on ${pressed}`).toBeGreaterThanOrEqual(4.5);
    });

    it.each(COLORS)('outline %s: the edge makes 3:1 at rest and pressed', (color) => {
      const { held } = paints('outline', color);
      const pressed = over(held.pressed.backgroundColor, fill);
      expect(ratio(held.container.borderColor, fill)).toBeGreaterThanOrEqual(3);
      expect(ratio(held.pressed.borderColor, fill)).toBeGreaterThanOrEqual(3);
      expect(ratio(held.pressed.borderColor, pressed)).toBeGreaterThanOrEqual(3);
    });

    it('holds an active text button, whose rest ground is the wash', () => {
      const { held } = paints('text', 'primary', true);
      expect(ratio(held.label.color, over(held.container.backgroundColor, fill))).toBeGreaterThanOrEqual(4.5);
    });

    it.each(['solid', 'gradient'] as const)('%s keeps its paint: the same object', (variant) => {
      const { own, held } = paints(variant, 'primary');
      expect(held).toBe(own);
    });

    it('keeps the fills and widths the variant chose', () => {
      const { own, held } = paints('outline', 'success');
      expect(held.container).toMatchObject({ backgroundColor: own.container.backgroundColor, borderWidth: own.container.borderWidth });
      expect(held.pressed.backgroundColor).toBe(own.pressed.backgroundColor);
    });
  });

  it('returns the paint as it was with no ground', () => {
    const palette = buttonPalette(theme, 'primary');
    const own = paintFor(theme, 'outline', 'primary', palette, false);
    expect(paintOnSoftGround(theme, 'outline', false, palette, own, undefined)).toBe(own);
  });
});

describe('Button on a soft ground (native), rendered', () => {
  const theme = createUiTheme({ mode: 'light' });

  it('paints the held label and edge, and hands no `ground` to the pressable', () => {
    const palette = buttonPalette(theme, 'warning');
    const own = paintFor(theme, 'outline', 'warning', palette, false);
    const held = paintOnSoftGround(theme, 'outline', false, palette, own, 'soft-danger');
    expect(held.label.color).not.toBe(own.label.color);
    render(
      <UiProvider theme={theme}>
        <Button variant="outline" color="warning" ground={softGround('soft-danger')} dataTestId="b">
          Atendido
        </Button>
      </UiProvider>,
    );
    expect(screen.getByTestId('b')).not.toHaveAttribute('ground');
    expect(screen.getByText('Atendido')).toHaveStyle({ color: String(held.label.color) });
    expect(screen.getByTestId('b')).toHaveStyle({ borderTopColor: String(held.container.borderColor) });
  });
});

function Warned({ color }: { color: string }): null {
  useUnmeasuredGroundWarning(color);
  return null;
}

describe('Button on a ground that cannot be measured (native)', () => {
  const plain = createUiTheme({ mode: 'light' });
  const named = { ...plain, palette: { ...plain.palette, background: { ...plain.palette.background, paper: 'var(--paper)' }, success: { ...plain.palette.success, main: 'var(--success)' } } };
  const palette = buttonPalette(plain, 'primary');
  const own = paintFor(plain, 'text', 'primary', palette, false);

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('returns the paint as it was, and names the value', () => {
    expect(paintOnSoftGround(named, 'text', false, palette, own, 'soft-success')).toBe(own);
    expect(unmeasuredOnSoftGround(named, 'text', false, palette, own, 'soft-success')).toBe('var(--paper)');
    expect(unmeasuredOnSoftGround(plain, 'text', false, palette, own, 'soft-success')).toBeUndefined();
  });

  it('says so in development only', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { rerender } = render(<Warned color="var(--paper)" />);
    rerender(<Warned color="var(--paper)" />);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toContain('var(--paper)');
    vi.stubEnv('NODE_ENV', 'production');
    render(<Warned color="var(--paper)" />);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('is said by the button itself, and by none it can measure', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const button = (name: SoftGroundName): React.ReactElement => (
      <UiProvider theme={named}>
        <Button variant="text" ground={softGround(name)}>Iniciar</Button>
      </UiProvider>
    );
    render(button('soft-success'));
    expect(warn.mock.calls.flat().filter((line) => String(line).startsWith('Button: `ground`'))).toHaveLength(1);
    warn.mockClear();
    render(<Button variant="text" ground={softGround('soft-success')}>Iniciar</Button>);
    expect(warn).not.toHaveBeenCalled();
  });
});
