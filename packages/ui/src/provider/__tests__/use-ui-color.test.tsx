import { ThemeProvider, createTheme } from '@mui/material/styles/index.js';
import { render, renderHook, screen } from '@testing-library/react';
import * as React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { createUiTheme, type UiThemeMode } from '../../tokens/theme';
import * as provider from '../index';
import { ThemeScope } from '../ThemeScope';
import { UI_COLOR_KEYS, uiColorOf } from '../ui-color';
import { UiProvider } from '../UiProvider';
import { useUiColor } from '../use-ui-color';
import { useUiTheme } from '../use-ui-theme';

const Probe = ({ id = 'probe' }: { id?: string }) => (
  <span data-testid={id}>{`${useUiColor('primary.main')} ${useUiColor('background.default')}`}</span>
);

const HOST = createTheme({
  palette: { mode: 'dark', primary: { main: '#00897b' }, error: { main: '#b3261e' }, background: { default: '#101418' } },
});

describe('useUiColor (web)', () => {
  it('is exported by @12-apps/ui/provider', () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => <ThemeProvider theme={HOST}>{children}</ThemeProvider>;
    const { result } = renderHook(() => provider.useUiColor('primary.main' satisfies provider.UiColorKey), { wrapper });
    expect(result.current).toBe('#00897b');
  });

  it("reads MUI's default theme with no provider at all", () => {
    render(<Probe />);
    const { palette } = createTheme();
    expect(screen.getByTestId('probe')).toHaveTextContent(`${palette.primary.main} ${palette.background.default}`);
  });

  it("reads the host's own MUI theme, danger from MUI's error", () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => <ThemeProvider theme={HOST}>{children}</ThemeProvider>;
    const { result } = renderHook(
      () => [useUiColor('primary.main'), useUiColor('background.default'), useUiColor('danger.main')],
      { wrapper },
    );
    expect(result.current).toEqual(['#00897b', '#101418', '#b3261e']);
  });

  it.each<UiThemeMode>(['light', 'dark'])('gives every key of a %s UiProvider the colour useUiTheme and native give', (mode) => {
    const ui = createUiTheme({ mode, palette: { primary: '#6a1b9a', danger: '#c2185b' } });
    const wrapper = ({ children }: { children: React.ReactNode }) => <UiProvider theme={ui}>{children}</UiProvider>;
    const { result } = renderHook(
      () => {
        const { palette } = useUiTheme();
        return UI_COLOR_KEYS.map((key) => ({ key, hook: useUiColor(key), view: uiColorOf(palette, key) }));
      },
      { wrapper },
    );
    expect(result.current).toHaveLength(30);
    for (const { key, hook, view } of result.current) {
      expect({ key, hook, view }).toEqual({ key, hook: uiColorOf(ui.palette, key), view: uiColorOf(ui.palette, key) });
      expect(hook).toMatch(/^(#|rgb)/);
    }
  });

  it("inside a ThemeScope reads the scope's colour, and the page's around it", () => {
    render(
      <ThemeProvider theme={createTheme()}>
        <Probe id="page" />
        <ThemeScope theme={HOST}>
          <Probe id="scope" />
        </ThemeScope>
      </ThemeProvider>,
    );
    expect(screen.getByTestId('scope')).toHaveTextContent('#00897b #101418');
    expect(screen.getByTestId('page')).toHaveTextContent('#1976d2 #fff');
  });

  it('follows a change of theme while mounted', () => {
    const drawn = (theme: typeof HOST) => (
      <ThemeProvider theme={theme}>
        <Probe />
      </ThemeProvider>
    );
    const { rerender } = render(drawn(createTheme()));
    expect(screen.getByTestId('probe')).toHaveTextContent('#1976d2 #fff');
    rerender(drawn(HOST));
    expect(screen.getByTestId('probe')).toHaveTextContent('#00897b #101418');
  });

  it('answers on a server render', () => {
    expect(renderToString(<ThemeProvider theme={HOST}><Probe /></ThemeProvider>)).toContain('#00897b #101418');
  });
});
