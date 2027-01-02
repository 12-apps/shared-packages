/**
 * The dialog's words read at 4.5:1 and its X at 3:1 on the paper each variant
 * paints (FUT-7781). The destructive tint and MUI's dark elevation overlay move
 * the paper away from `background.paper`, and the muted ink and the light grey X
 * were chosen for neither: a host's light theme read 4.40:1 and 2.28:1.
 */
import { ThemeProvider, createTheme, getOverlayAlpha, type Theme } from '@mui/material/styles';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { alpha, blend, rgbValues } from '../../../../tokens/color';
import { exactRatio, inkOn } from '../../../form/Button/Button.hover';
import { PT_BR_CONFIRM_ACTION_COPY } from '../../../../pt-BR';
import { ConfirmAction } from '../../../feedback/ConfirmAction';
import { AlertDialog } from '../AlertDialog';

const THEMES: Record<string, Theme> = {
  'the default light theme': createTheme(),
  'the default dark theme': createTheme({ palette: { mode: 'dark' } }),
  'a host light theme': createTheme({
    palette: {
      background: { default: '#F4F6F3', paper: '#F4F6F3' },
      text: { primary: '#1C231C', secondary: '#667065' },
      error: { main: '#A83A2A' },
    },
  }),
  'a host dark theme': createTheme({
    palette: {
      mode: 'dark',
      background: { default: '#1C231C', paper: '#283127' },
      text: { primary: '#F4F6F3', secondary: '#A5AEA3' },
      error: { main: '#DF8D81' },
    },
  }),
};

/** The paper as the eye sees it: the error's 5% tint, or MUI's white overlay at a dialog's elevation by night. */
const paperOf = (theme: Theme, variant: 'default' | 'destructive'): string => {
  const { background, error, mode } = theme.palette;
  if (variant === 'destructive') return blend(background.paper, error.main, 0.05);
  return mode === 'dark' ? blend(background.paper, '#ffffff', Number(getOverlayAlpha(24))) : background.paper;
};

const ratio = (ink: string, ground: string): number => exactRatio(rgbValues(inkOn(ink, ground)), rgbValues(ground));
const inkOf = (part: string): string => getComputedStyle(screen.getByTestId(`dlg-${part}`)).color;

/** The colour a browser gives a button that is off: this DOM takes the last rule that matches, a browser the one that names most classes. */
const offInkOf = (part: string): string => {
  const button = screen.getByTestId(`dlg-${part}-button`);
  const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]).filter((rule): rule is CSSStyleRule => 'selectorText' in rule);
  const written = rules.filter(({ selectorText, style }) => style.color && button.matches(selectorText)).map(({ selectorText, style }) => ({ color: style.color, weight: selectorText.split('.').length }));
  return written.reduce((won, rule) => (rule.weight >= won.weight ? rule : won), { color: '', weight: 0 }).color;
};

afterEach(cleanup);

describe.each(Object.entries(THEMES))('AlertDialog in %s', (_name, theme) => {
  describe.each(['default', 'destructive'] as const)('%s', (variant) => {
    const open = (here: Theme = theme): void => {
      render(
        <ThemeProvider theme={here}>
          <AlertDialog open variant={variant} title="Arquivar?" description="Sai das TVs agora." data-testid="dlg" />
        </ThemeProvider>,
      );
    };

    it('writes the description at 4.5:1 on its own paper', () => {
      open();
      expect(ratio(inkOf('description'), paperOf(theme, variant))).toBeGreaterThanOrEqual(4.5);
    });

    it.each([3, 4.5])('draws the X at the %s a theme declares for a mark, at rest, hovered, and under the focus ripple', (nonText) => {
      open({ ...theme, contrast: { nonText } });
      const x = inkOf('close-button');
      const rest = paperOf(theme, variant);
      const hovered = inkOn(alpha(theme.palette.action.active, theme.palette.action.hoverOpacity), rest);
      for (const ground of [rest, hovered]) expect(ratio(x, ground)).toBeGreaterThanOrEqual(nonText);
      // MUI's focus ripple is a wash of the X's own ink at 0.3: by night even white reads under 4.5 on a wash of white.
      const focused = (ink: string): number => ratio(ink, blend(hovered, ink, 0.3));
      expect(focused(x)).toBeGreaterThanOrEqual(Math.min(nonText, Math.max(focused('#ffffff'), focused('#000000'))));
    });
  });
});

describe.each(Object.entries(THEMES))('the action buttons of an AlertDialog that loads, in %s', (_name, theme) => {
  it.each((['default', 'destructive'] as const).flatMap((variant) => (['confirm', 'cancel'] as const).map((emphasis) => ({ variant, emphasis }))))('read in the range of a disabled label: $variant, $emphasis filled', ({ variant, emphasis }) => {
    render(
      <ThemeProvider theme={theme}>
        <AlertDialog open loading variant={variant} emphasis={emphasis} title="Arquivar?" description="Sai das TVs agora." data-testid="dlg" />
      </ThemeProvider>,
    );
    // The library turns MUI's elevation overlay off, which this DOM does not apply: the default paper is the theme's own.
    const paper = variant === 'destructive' ? paperOf(theme, variant) : theme.palette.background.paper;
    const filled = inkOn(theme.palette.action.disabledBackground, paper);
    for (const [part, ground] of [[emphasis, filled], [emphasis === 'confirm' ? 'cancel' : 'confirm', paper]] as const) {
      const read = ratio(offInkOf(part), ground);
      expect(read).toBeGreaterThanOrEqual(2.8);
      expect(read).toBeLessThanOrEqual(3.2);
    }
  });
});

it('writes the type-to-confirm label of a ConfirmAction at 4.5:1 on the same paper', () => {
  const theme = THEMES['a host light theme'] as Theme;
  render(
    <ThemeProvider theme={theme}>
      <ConfirmAction
        title="Excluir a categoria?"
        confirmText="Excluir"
        errorText="Não foi possível excluir."
        copy={PT_BR_CONFIRM_ACTION_COPY}
        typeToConfirm="Bebidas"
        typeToConfirmLabel="Digite Bebidas"
        onConfirm={() => undefined}
      >
        {(open) => <button type="button" onClick={open}>abrir</button>}
      </ConfirmAction>
    </ThemeProvider>,
  );
  fireEvent.click(screen.getByText('abrir'));
  const { color } = getComputedStyle(screen.getByText('Digite Bebidas'));
  expect(ratio(color, paperOf(theme, 'destructive'))).toBeGreaterThanOrEqual(4.5);
});

it('keeps the muted ink where it already reads', () => {
  const theme = createTheme();
  render(
    <ThemeProvider theme={theme}>
      <AlertDialog open variant="destructive" title="Arquivar?" description="Sai das TVs agora." data-testid="dlg" />
    </ThemeProvider>,
  );
  expect(inkOf('description')).toBe('rgba(0, 0, 0, 0.6)');
});
