import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { Text } from 'react-native';
import { describe, expect, it } from 'vitest';

import { UiProvider } from './UiProvider.native';
import { Heading } from '../components/typography/Heading/Heading.native';
import { useUiTheme } from './use-ui-theme.native';
import { createUiTheme, DEFAULT_UI_THEME } from '../tokens/theme';

function Probe(): React.JSX.Element {
  const theme = useUiTheme();
  return <Text testID="probe">{`${theme.mode}:${theme.palette.primary.main}:${theme.spacing(1)}`}</Text>;
}

describe('UiProvider (native)', () => {
  it('falls back to the package default without a provider', () => {
    render(<Probe />);
    expect(screen.getByTestId('probe')).toHaveTextContent(`light:${DEFAULT_UI_THEME.palette.primary.main}:8`);
  });

  it('accepts options and builds the theme', () => {
    render(
      <UiProvider theme={{ mode: 'dark', spacingUnit: 4 }}>
        <Probe />
      </UiProvider>,
    );
    expect(screen.getByTestId('probe')).toHaveTextContent('dark:#818CF8:4');
  });

  it('accepts a built theme as is', () => {
    const theme = createUiTheme({ palette: { primary: '#00897b' } });
    render(
      <UiProvider theme={theme}>
        <Probe />
      </UiProvider>,
    );
    expect(screen.getByTestId('probe')).toHaveTextContent('light:#00897b:8');
  });

  it('the nearest provider wins', () => {
    render(
      <UiProvider theme={{ mode: 'dark' }}>
        <UiProvider theme={{ mode: 'light' }}>
          <Probe />
        </UiProvider>
      </UiProvider>,
    );
    expect(screen.getByTestId('probe')).toHaveTextContent(/^light:/);
  });

  it('draws a themed heading at the theme\'s size (the web draws the same, see __tests__/UiProvider.heading.test.tsx)', () => {
    const ui = createUiTheme();
    const { heading } = ui.typography;
    const themed = {
      ...ui,
      typography: {
        ...ui.typography,
        heading: { ...heading, h1: { ...heading.h1, fontSize: 40 }, h3: { ...heading.h3, fontSize: 18 } },
      },
    };
    render(
      <UiProvider theme={themed}>
        <Heading level="h1" dataTestId="h1">Balança</Heading>
        <Heading level="h3" dataTestId="h3">Prato</Heading>
        <Heading level="h2" dataTestId="h2">Untouched</Heading>
      </UiProvider>,
    );
    expect(screen.getByTestId('h1').style.fontSize).toBe('40px');
    expect(screen.getByTestId('h3').style.fontSize).toBe('18px');
    expect(screen.getByTestId('h2').style.fontSize).toBe('28px');
  });
});
