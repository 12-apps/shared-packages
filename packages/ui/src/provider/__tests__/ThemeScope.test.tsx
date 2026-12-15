import Button from '@mui/material/Button/index.js';
import { createTheme, ThemeProvider, useTheme, type Theme } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { createUiTheme } from '../../tokens/theme';
import { surfaces } from '../../tokens/surfaces';
import { ThemeScope } from '../ThemeScope';
import { UiProvider } from '../UiProvider';
import { useUiTheme } from '../use-ui-theme';

/** What a subtree reads: `useUiTheme`'s mode and primary, and MUI's own raised surface. */
function Probe({ id }: { id: string }): React.JSX.Element {
  const ui = useUiTheme();
  const mui = useTheme();
  return <span data-testid={id}>{`${ui.mode}:${ui.palette.primary.main}:${surfaces(mui).raised}`}</span>;
}

/** The host's built themes, the way a host app builds them: `createTheme`, with its own keys. */
function hostTheme(mode: 'light' | 'dark', primary: string, raised: string): Theme {
  return createTheme({ palette: { mode, primary: { main: primary } }, uiSurfaces: { raised } });
}

const page = hostTheme('light', '#1565c0', '#fafafa');
const tv = hostTheme('dark', '#00897b', '#2b2b2b');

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
    expect(screen.getByTestId('inside')).toHaveTextContent('dark:#00897b:#2b2b2b');
    expect(screen.getByTestId('before')).toHaveTextContent('light:#1565c0:#fafafa');
    expect(screen.getByTestId('after')).toHaveTextContent('light:#1565c0:#fafafa');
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
    expect(screen.getByTestId('inner-scope')).toHaveTextContent('dark:#ff7043:#333333');
    expect(screen.getByTestId('outer-scope')).toHaveTextContent('dark:#00897b:#2b2b2b');
    expect(screen.getByTestId('outer-scope-after')).toHaveTextContent('dark:#00897b:#2b2b2b');
  });

  it('mounts a built MUI theme as it is: the same object, its component overrides drawn', () => {
    const themed = createTheme(tv, {
      components: { MuiButton: { styleOverrides: { root: { letterSpacing: '3px' } } } },
    });
    let seen: Theme | undefined;
    function Capture(): null {
      seen = useTheme();
      return null;
    }
    render(
      <ThemeProvider theme={page}>
        <ThemeScope theme={themed}>
          <Capture />
          <Button data-testid="scoped-button">Pronto</Button>
        </ThemeScope>
        <Button data-testid="page-button">Pronto</Button>
      </ThemeProvider>,
    );
    expect(seen).toBe(themed);
    expect(screen.getByTestId('scoped-button')).toHaveStyle({ letterSpacing: '3px' });
    expect(screen.getByTestId('page-button')).not.toHaveStyle({ letterSpacing: '3px' });
  });

  it('replaces the outer theme: a key only the outer theme states does not reach the subtree', () => {
    const plain = createTheme({ palette: { mode: 'dark' } });
    let seen: Theme | undefined;
    function Capture(): null {
      seen = useTheme();
      return null;
    }
    render(
      <ThemeProvider theme={page}>
        <ThemeScope theme={plain}>
          <Capture />
          <Probe id="plain" />
        </ThemeScope>
      </ThemeProvider>,
    );
    expect(seen?.uiSurfaces).toBeUndefined();
    // With no stated surface, raised is the scoped theme's own paper, not the page's #fafafa.
    expect(screen.getByTestId('plain')).toHaveTextContent(`dark:${plain.palette.primary.main}:${plain.palette.background.paper}`);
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
});
