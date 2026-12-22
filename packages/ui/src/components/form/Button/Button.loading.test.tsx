import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Button } from './Button';
import { getColorFromTheme } from './Button.styles';
import { buttonLabelFills } from './Button.variants';
import { createTheme, ThemeProvider } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { createUiTheme } from '../../../tokens/theme';

describe('Button (web) — loading keeps the name (FUT-3646)', () => {
  // FUT-3646: the spinner used to REPLACE the label, so a loading button had no
  // accessible name at all — a screen reader heard "button, dimmed".
  it('keeps its accessible name while loading, and says it is busy', () => {
    const { rerender } = render(<Button dataTestId="b">Salvar</Button>);
    expect(screen.getByRole('button', { name: 'Salvar' })).not.toHaveAttribute('aria-busy');
    rerender(
      <Button dataTestId="b" loading>
        Salvar
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Salvar' });
    expect(button).toHaveAttribute('aria-busy', 'true');
    // FUT-5466: busy and unavailable, but never natively disabled — it keeps keyboard focus.
    expect(button).not.toBeDisabled();
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByTestId('b-loading')).toBeInTheDocument();
    // Transparent, not hidden: `visibility` or `display` would drop the name again.
    const label = screen.getByTestId('b-busy-label');
    expect(label).toHaveTextContent('Salvar');
    expect(label).toHaveStyle({ opacity: '0' });
    expect(label).not.toHaveStyle({ visibility: 'hidden' });
  });

  it('lets an explicit aria-label name a loading button', () => {
    render(
      <Button loading aria-label="Salvando pedido">
        Salvar
      </Button>,
    );
    expect(screen.getByRole('button', { name: 'Salvando pedido' })).toHaveAttribute('aria-busy', 'true');
  });

  // The icon is kept too: dropping it made an icon-and-label button jump 28px
  // narrower when loading began, and a square icon button turn into a slab.
  it('keeps its icon, transparent, while loading', () => {
    render(
      <Button dataTestId="b" icon={<span>+</span>} loading>
        Salvar
      </Button>,
    );
    expect(screen.getByTestId('b-icon')).toHaveStyle({ opacity: '0' });
    expect(screen.getByRole('button', { name: '+ Salvar' })).toHaveAttribute('aria-busy', 'true');
  });

  it('keeps an icon-only button square while loading', () => {
    const { rerender } = render(<Button dataTestId="b" icon={<span>+</span>} aria-label="Adicionar" />);
    const idle = getComputedStyle(screen.getByTestId('b'));
    const idleShape = { minWidth: idle.minWidth, width: idle.width, padding: idle.padding };
    rerender(<Button dataTestId="b" icon={<span>+</span>} aria-label="Adicionar" loading />);
    const busy = getComputedStyle(screen.getByTestId('b'));
    expect({ minWidth: busy.minWidth, width: busy.width, padding: busy.padding }).toEqual(idleShape);
    expect(screen.getByRole('button', { name: 'Adicionar' })).toHaveAttribute('aria-busy', 'true');
  });
});

/**
 * FUT-8028: a loading gradient button keeps its gradient, and the spinner is
 * information, not a disabled label. In MUI's disabled grey it read 1.33 to 2.27.
 */
describe.each(['light', 'dark'] as const)('the spinner of a loading gradient Button (web), %s', (mode) => {
  const themeAt = (primary: string | undefined, text: number) =>
    createTheme(muiThemeOptionsFrom(createUiTheme({ mode, contrast: { text }, ...(primary ? { palette: { primary } } : {}) })));
  const inkOf = (theme: ReturnType<typeof themeAt>, props: React.ComponentProps<typeof Button>): string => {
    render(<ThemeProvider theme={theme}><Button variant="gradient" dataTestId="b" {...props}>Salvar</Button></ThemeProvider>);
    return getComputedStyle(screen.getByTestId('b')).color;
  };

  it.each([
    [undefined, 4.5], [undefined, 7], ['#0E9F6E', 4.5], ['#0E9F6E', 7], ['rgba(21, 101, 192, 0.6)', 4.5], ['rgba(21, 101, 192, 0.6)', 7],
  ] as const)('writes in the ink of the fill, brand %s at %s', (primary, text) => {
    const theme = themeAt(primary, text);
    const ink = inkOf(theme, { loading: true });
    const stops = buttonLabelFills(theme, 'gradient', getColorFromTheme(theme, 'primary'), 'primary');
    expect(stops).toHaveLength(2);
    for (const stop of stops) expect(exactSeen(ink, stop)).toBeGreaterThanOrEqual(text);
  });

  it('leaves a disabled one in the disabled grey', () => {
    const theme = themeAt(undefined, 4.5);
    expect(inkOf(theme, { disabled: true }).replace(/\s/g, '')).toBe(theme.palette.action.disabled.replace(/\s/g, ''));
  });
});
