import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { Text } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

import { ThemeScope } from './ThemeScope.native';
import type { ThemeScopeOuter } from './ThemeScope.types.native';
import { UiProvider } from './UiProvider.native';
import { useUiTheme } from './use-ui-theme.native';
import { Heading } from '../components/typography/Heading/Heading.native';
import { createUiTheme } from '../tokens/theme';

function Probe({ id }: { id: string }): React.JSX.Element {
  const theme = useUiTheme();
  return <Text testID={id}>{`${theme.mode}:${theme.palette.primary.main}`}</Text>;
}

const page = createUiTheme({ mode: 'light', palette: { primary: '#1565c0' } });
const tv = createUiTheme({ mode: 'dark', palette: { primary: '#00897b' } });

describe('ThemeScope (native)', () => {
  it('draws its subtree with the scoped theme, and its siblings keep the outer one', () => {
    render(
      <UiProvider theme={page}>
        <Probe id="before" />
        <ThemeScope theme={tv}>
          <Probe id="inside" />
        </ThemeScope>
        <Probe id="after" />
      </UiProvider>,
    );
    expect(screen.getByTestId('inside')).toHaveTextContent('dark:#00897b');
    expect(screen.getByTestId('before')).toHaveTextContent('light:#1565c0');
    expect(screen.getByTestId('after')).toHaveTextContent('light:#1565c0');
  });

  it('nested scopes: the innermost wins, and each outer one still holds around it', () => {
    render(
      <UiProvider theme={page}>
        <ThemeScope theme={tv}>
          <Probe id="outer-scope" />
          <ThemeScope theme={{ mode: 'dark', palette: { primary: '#ff7043' } }}>
            <Probe id="inner-scope" />
          </ThemeScope>
          <Probe id="outer-scope-after" />
        </ThemeScope>
      </UiProvider>,
    );
    expect(screen.getByTestId('inner-scope')).toHaveTextContent('dark:#ff7043');
    expect(screen.getByTestId('outer-scope')).toHaveTextContent('dark:#00897b');
    expect(screen.getByTestId('outer-scope-after')).toHaveTextContent('dark:#00897b');
  });

  it('the components under it paint from the scoped theme', () => {
    render(
      <UiProvider theme={page}>
        <Heading level="h2" dataTestId="page-heading">Pedidos</Heading>
        <ThemeScope theme={tv}>
          <Heading level="h2" dataTestId="tv-heading">Pedidos</Heading>
        </ThemeScope>
      </UiProvider>,
    );
    expect(screen.getByTestId('tv-heading').style.color).not.toBe(screen.getByTestId('page-heading').style.color);
  });

  it('takes a function of the theme around: the role it names changes, the rest stays, and it runs once', () => {
    const tinted = vi.fn((outer: ThemeScopeOuter): ThemeScopeOuter => ({
      ...outer,
      palette: { ...outer.palette, primary: { ...outer.palette.primary, main: '#ff7043' } },
    }));
    const tree = (): React.JSX.Element => (
      <UiProvider theme={page}>
        <ThemeScope theme={tv}>
          <ThemeScope theme={tinted}>
            <Probe id="tinted" />
          </ThemeScope>
          <Probe id="around" />
        </ThemeScope>
      </UiProvider>
    );
    const { rerender } = render(tree());
    expect(screen.getByTestId('tinted')).toHaveTextContent('dark:#ff7043');
    expect(screen.getByTestId('around')).toHaveTextContent('dark:#00897b');
    rerender(tree());
    expect(tinted).toHaveBeenCalledTimes(1);
  });

  it('follows the theme around when it changes', () => {
    const same = (outer: ThemeScopeOuter): ThemeScopeOuter => outer;
    const tree = (around: typeof page): React.JSX.Element => (
      <UiProvider theme={around}>
        <ThemeScope theme={same}>
          <Probe id="scoped" />
        </ThemeScope>
      </UiProvider>
    );
    const { rerender } = render(tree(page));
    expect(screen.getByTestId('scoped')).toHaveTextContent('light:#1565c0');
    rerender(tree(tv));
    expect(screen.getByTestId('scoped')).toHaveTextContent('dark:#00897b');
  });
});
