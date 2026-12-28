import { render, renderHook, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import * as provider from './index.native';
import { ThemeScope } from './ThemeScope.native';
import { UI_COLOR_KEYS, uiColorOf } from './ui-color';
import { UiProvider } from './UiProvider.native';
import { useUiColor } from './use-ui-color.native';
import { createUiTheme, DEFAULT_UI_THEME, type UiThemeMode } from '../tokens/theme';

const Probe = ({ id = 'probe' }: { id?: string }) => (
  <span data-testid={id}>{`${useUiColor('primary.main')} ${useUiColor('background.default')}`}</span>
);

const TV = { mode: 'dark', palette: { primary: '#00897b', background: { default: '#101418' } } } as const;

describe('useUiColor (native)', () => {
  it('is exported by @12-apps/ui/provider', () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => <UiProvider theme={TV}>{children}</UiProvider>;
    const { result } = renderHook(() => provider.useUiColor('primary.main' satisfies provider.UiColorKey), { wrapper });
    expect(result.current).toBe('#00897b');
  });

  it('reads the package default theme with no provider', () => {
    render(<Probe />);
    const { palette } = DEFAULT_UI_THEME;
    expect(screen.getByTestId('probe')).toHaveTextContent(`${palette.primary.main} ${palette.background.default}`);
  });

  it.each<UiThemeMode>(['light', 'dark'])("reads every key off a %s provider's theme", (mode) => {
    const ui = createUiTheme({ mode, palette: { primary: '#6a1b9a', danger: '#c2185b' } });
    const wrapper = ({ children }: { children: React.ReactNode }) => <UiProvider theme={ui}>{children}</UiProvider>;
    const { result } = renderHook(() => UI_COLOR_KEYS.map((key) => useUiColor(key)), { wrapper });
    expect(result.current).toEqual(UI_COLOR_KEYS.map((key) => uiColorOf(ui.palette, key)));
    expect(result.current).toEqual(expect.arrayContaining(['#6a1b9a', '#c2185b', ui.palette.divider, ui.palette.text.disabled]));
  });

  it("reads the innermost scope's colour, and follows a change of theme", () => {
    const drawn = (page: string) => (
      <UiProvider theme={{ palette: { primary: page } }}>
        <Probe id="page" />
        <ThemeScope theme={TV}>
          <Probe id="scope" />
        </ThemeScope>
      </UiProvider>
    );
    const { rerender } = render(drawn('#1565c0'));
    expect(screen.getByTestId('page')).toHaveTextContent('#1565c0');
    expect(screen.getByTestId('scope')).toHaveTextContent('#00897b #101418');
    rerender(drawn('#ad1457'));
    expect(screen.getByTestId('page')).toHaveTextContent('#ad1457');
    expect(screen.getByTestId('scope')).toHaveTextContent('#00897b #101418');
  });
});
