import Button from '@mui/material/Button/index.js';
import { createTheme, ThemeProvider, useTheme, type Theme } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { softSignal, surfaces } from '../../tokens/surfaces';
import { createUiTheme } from '../../tokens/theme';
import { ThemeScope } from '../ThemeScope';
import type { ThemeScopeOuter } from '../ThemeScope.types';
import { UiProvider } from '../UiProvider';
import { useUiTheme } from '../use-ui-theme';

/** What a subtree reads: `useUiTheme`'s mode and primary, MUI's raised surface and its soft success. */
function Probe({ id }: { id: string }): React.JSX.Element {
  const ui = useUiTheme();
  const mui = useTheme();
  return <span data-testid={id}>{`${ui.mode}:${ui.palette.primary.main}:${surfaces(mui).raised}:${softSignal(mui, 'success')}`}</span>;
}

/** Hands the MUI theme the subtree reads to `report`, so a test asserts on the mock's calls. */
function ThemeReport({ report }: { report: (theme: Theme) => void }): null {
  report(useTheme());
  return null;
}

/** The host's built themes, the way a host app builds them: `createTheme`, with its own keys. */
function hostTheme(mode: 'light' | 'dark', primary: string, raised: string): Theme {
  return createTheme({ palette: { mode, primary: { main: primary } }, uiSurfaces: { raised }, uiSoftSignal: { success: `${raised}-soft` } });
}

const page = hostTheme('light', '#1565c0', '#fafafa');
const tv = hostTheme('dark', '#00897b', '#2b2b2b');

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ThemeScope (web)', () => {
  it('draws its subtree with the scoped theme, and its siblings keep the outer one', () => {
    render(
      <ThemeProvider theme={page}>
        <Probe id="before" />
        <ThemeScope theme={tv}>
          <Probe id="inside" />
        </ThemeScope>
        <Probe id="after" />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('inside')).toHaveTextContent('dark:#00897b:#2b2b2b:#2b2b2b-soft');
    expect(screen.getByTestId('before')).toHaveTextContent('light:#1565c0:#fafafa:#fafafa-soft');
    expect(screen.getByTestId('after')).toHaveTextContent('light:#1565c0:#fafafa:#fafafa-soft');
  });

  it('nested scopes: the innermost wins, and each outer one still holds around it', () => {
    const night = hostTheme('dark', '#ff7043', '#333333');
    render(
      <ThemeProvider theme={page}>
        <ThemeScope theme={tv}>
          <Probe id="outer-scope" />
          <ThemeScope theme={night}>
            <Probe id="inner-scope" />
          </ThemeScope>
          <Probe id="outer-scope-after" />
        </ThemeScope>
      </ThemeProvider>,
    );
    expect(screen.getByTestId('inner-scope')).toHaveTextContent('dark:#ff7043:#333333:#333333-soft');
    expect(screen.getByTestId('outer-scope')).toHaveTextContent('dark:#00897b:#2b2b2b:#2b2b2b-soft');
    expect(screen.getByTestId('outer-scope-after')).toHaveTextContent('dark:#00897b:#2b2b2b:#2b2b2b-soft');
  });

  it('mounts a built MUI theme as it is: the same object, its component overrides drawn', () => {
    const themed = createTheme(tv, {
      components: { MuiButton: { styleOverrides: { root: { letterSpacing: '3px' } } } },
    });
    const report = vi.fn<(theme: Theme) => void>();
    render(
      <ThemeProvider theme={page}>
        <ThemeScope theme={themed}>
          <ThemeReport report={report} />
          <Button data-testid="scoped-button">Pronto</Button>
        </ThemeScope>
        <Button data-testid="page-button">Pronto</Button>
      </ThemeProvider>,
    );
    expect(report.mock.lastCall?.[0]).toBe(themed);
    expect(screen.getByTestId('scoped-button')).toHaveStyle({ letterSpacing: '3px' });
    expect(screen.getByTestId('page-button')).not.toHaveStyle({ letterSpacing: '3px' });
  });

  it('replaces the outer theme: no key, soft signal or component override of the outer theme reaches the subtree', () => {
    const outer = createTheme(page, {
      components: { MuiButton: { styleOverrides: { root: { letterSpacing: '5px' } } } },
    });
    const plain = createTheme({ palette: { mode: 'dark' } });
    const report = vi.fn<(theme: Theme) => void>();
    render(
      <ThemeProvider theme={outer}>
        <ThemeScope theme={plain}>
          <ThemeReport report={report} />
          <Probe id="plain" />
          <Button data-testid="scoped-button">Pronto</Button>
        </ThemeScope>
      </ThemeProvider>,
    );
    const seen = report.mock.lastCall?.[0];
    expect(seen?.uiSurfaces).toBeUndefined();
    expect(seen?.uiSoftSignal).toBeUndefined();
    expect(seen?.components?.MuiButton).toBeUndefined();
    // With nothing stated, raised and the soft success come from the scoped theme's own paper.
    expect(screen.getByTestId('plain')).toHaveTextContent(
      `dark:${plain.palette.primary.main}:${plain.palette.background.paper}:${softSignal(plain, 'success')}`,
    );
    expect(screen.getByTestId('scoped-button')).not.toHaveStyle({ letterSpacing: '5px' });
  });

  it('a UiTheme scope under a host theme with its own keys does not take them either', () => {
    render(
      <ThemeProvider theme={page}>
        <ThemeScope theme={{ mode: 'dark' }}>
          <Probe id="ui-scope" />
        </ThemeScope>
      </ThemeProvider>,
    );
    expect(screen.getByTestId('ui-scope')).not.toHaveTextContent('#fafafa');
  });

  it('takes a UiTheme, or its options, as UiProvider does', () => {
    const teal = createUiTheme({ mode: 'dark', palette: { primary: '#00897b' } });
    render(
      <UiProvider>
        <ThemeScope theme={teal}>
          <Probe id="built" />
        </ThemeScope>
        <ThemeScope theme={{ mode: 'dark' }}>
          <Probe id="options" />
        </ThemeScope>
        <Probe id="outside" />
      </UiProvider>,
    );
    expect(screen.getByTestId('built')).toHaveTextContent(/^dark:#00897b:/);
    expect(screen.getByTestId('options')).toHaveTextContent(`dark:${createUiTheme({ mode: 'dark' }).palette.primary.main}:`);
    expect(screen.getByTestId('outside')).toHaveTextContent(/^light:/);
  });

  it('mounts with no theme above it, and MUI logs no error', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(
      <ThemeScope theme={tv}>
        <Probe id="root" />
      </ThemeScope>,
    );
    expect(screen.getByTestId('root')).toHaveTextContent('dark:#00897b:#2b2b2b:#2b2b2b-soft');
    expect(error).not.toHaveBeenCalled();
  });

  it('gives its subtree the scope\'s own ink and font, so plain text does not take the page\'s', () => {
    const page2 = createTheme({ palette: { mode: 'light' }, typography: { fontFamily: 'PageFont' } });
    const night = createTheme({ palette: { mode: 'dark' }, typography: { fontFamily: 'ScopeFont' } });
    render(
      <ThemeProvider theme={page2}>
        <div style={{ color: page2.palette.text.primary, fontFamily: 'PageFont' }}>
          <ThemeScope theme={night}>
            <span data-testid="plain-text">Pedidos</span>
          </ThemeScope>
        </div>
      </ThemeProvider>,
    );
    const text = screen.getByTestId('plain-text');
    // The ink is inherited through the `display: contents` wrapper; jsdom inherits colour, not font, so the font is read where it is set.
    expect(getComputedStyle(text).color).toBe('rgb(255, 255, 255)');
    expect(text.closest<HTMLElement>('[data-theme-scope]')?.style.fontFamily).toBe('ScopeFont');
  });

  it('warns in development when given a CSS-variables theme', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const vars = createTheme({ cssVariables: true });
    render(
      <ThemeProvider theme={page}>
        <ThemeScope theme={vars}>
          <span>Pedidos</span>
        </ThemeScope>
      </ThemeProvider>,
    );
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('cssVariables'));
  });

  describe('a function of the theme around', () => {
    const tinted = (outer: ThemeScopeOuter): ThemeScopeOuter => ({
      ...outer,
      palette: { ...outer.palette, primary: { ...outer.palette.primary, main: '#ff7043' } },
    });

    it('changes the role it names and keeps the host\'s keys and component overrides', () => {
      const outer = createTheme(page, { components: { MuiButton: { styleOverrides: { root: { letterSpacing: '5px' } } } } });
      render(
        <ThemeProvider theme={outer}>
          <ThemeScope theme={tinted}>
            <Probe id="tinted" />
            <Button data-testid="scoped-button">Pronto</Button>
          </ThemeScope>
          <Probe id="after" />
        </ThemeProvider>,
      );
      expect(screen.getByTestId('tinted')).toHaveTextContent('light:#ff7043:#fafafa:#fafafa-soft');
      expect(screen.getByTestId('after')).toHaveTextContent('light:#1565c0:#fafafa:#fafafa-soft');
      expect(screen.getByTestId('scoped-button')).toHaveStyle({ letterSpacing: '5px' });
    });

    it('is handed the nearest scope\'s theme, and follows the theme around when it changes', () => {
      const tree = (theme: Theme): React.JSX.Element => (
        <ThemeProvider theme={page}>
          <ThemeScope theme={theme}>
            <ThemeScope theme={tinted}>
              <Probe id="tinted" />
            </ThemeScope>
          </ThemeScope>
        </ThemeProvider>
      );
      const { rerender } = render(tree(tv));
      expect(screen.getByTestId('tinted')).toHaveTextContent('dark:#ff7043:#2b2b2b');
      rerender(tree(page));
      expect(screen.getByTestId('tinted')).toHaveTextContent('light:#ff7043:#fafafa');
    });

    it('is not run again by a render that changes neither, so its subtree keeps one theme', () => {
      const derive = vi.fn(tinted);
      const report = vi.fn<(theme: Theme) => void>();
      const tree = (): React.JSX.Element => (
        <ThemeProvider theme={page}>
          <ThemeScope theme={derive}>
            <ThemeReport report={report} />
          </ThemeScope>
        </ThemeProvider>
      );
      const { rerender } = render(tree());
      rerender(tree());
      expect(derive).toHaveBeenCalledTimes(1);
      expect(report.mock.lastCall?.[0]).toBe(report.mock.calls[0]?.[0]);
    });

    it('starts from MUI\'s own theme with none above it', () => {
      render(
        <ThemeScope theme={tinted}>
          <Probe id="root" />
        </ThemeScope>,
      );
      expect(screen.getByTestId('root')).toHaveTextContent('light:#ff7043:');
    });
  });
});
