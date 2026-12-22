import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { Text } from 'react-native';
import { describe, expect, it } from 'vitest';

import { ThemeScope } from './ThemeScope.native';
import { UiProvider } from './UiProvider.native';
import { useUiTheme } from './use-ui-theme.native';
import { Heading } from '../components/typography/Heading/Heading.native';
import { createUiTheme } from '../tokens/theme';

function Probe({ id }: { id: string }): React.JSX.Element {
  const theme = useUiTheme();
  return <Text testID={id}>{`${theme.mode}:${theme.palette.primary.main}`}</Text>;
}

const page = createUiTheme({ mode: 'light', palette: { primary: '#1565c0' } });
const tv = createUiTheme({ mode: 'dark', palette: { primary: '#00695c' } });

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
    expect(screen.getByTestId('inside')).toHaveTextContent('dark:#00695c');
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
    expect(screen.getByTestId('outer-scope')).toHaveTextContent('dark:#00695c');
    expect(screen.getByTestId('outer-scope-after')).toHaveTextContent('dark:#00695c');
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
});
