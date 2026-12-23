import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Pressable, Text, View } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Portal, PortalHost } from './index.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

function ModeProbe({ id }: { id: string }) {
  return <Text testID={id}>{useUiTheme().mode}</Text>;
}

const layer = () => screen.queryByTestId('portal-host-layer');

describe('Portal (native)', () => {
  afterEach(() => vi.restoreAllMocks());

  it('renders into the host, outside the view it is written in', () => {
    render(
      <PortalHost>
        <View testID="here">
          <Portal>
            <Text>flutuante</Text>
          </Portal>
        </View>
      </PortalHost>,
    );
    expect(layer()).toHaveTextContent('flutuante');
    expect(screen.getByTestId('here')).not.toHaveTextContent('flutuante');
  });

  it('lets touches through where nothing is drawn, and draws no layer when empty', () => {
    const view = render(
      <PortalHost>
        <Portal>
          <View testID="floating">
            <Text>a</Text>
          </View>
        </Portal>
      </PortalHost>,
    );
    expect(getComputedStyle(layer() as HTMLElement).pointerEvents).toBe('none');
    expect(getComputedStyle(screen.getByTestId('floating')).pointerEvents).toBe('auto');
    view.rerender(
      <PortalHost>
        <Text>b</Text>
      </PortalHost>,
    );
    expect(layer()).toBeNull();
  });

  it('draws the layer at the modal height of the theme', () => {
    render(
      <PortalHost>
        <Portal>
          <Text>a</Text>
        </Portal>
      </PortalHost>,
    );
    expect(getComputedStyle(layer() as HTMLElement).zIndex).toBe('1300');
    expect(getComputedStyle(layer() as HTMLElement).position).toBe('absolute');
  });

  it('takes the height of its content in a parent that gives it none', () => {
    render(
      <PortalHost>
        <View testID="app" />
      </PortalHost>,
    );
    const root = screen.getByTestId('app').parentElement as HTMLElement;
    expect(getComputedStyle(root).flexGrow).toBe('1');
    expect(getComputedStyle(root).flexShrink).toBe('1');
    expect(getComputedStyle(root).flexBasis).not.toBe('0%');
  });

  it('follows its content, keeps its state and leaves the host on unmount', () => {
    function Counter({ label }: { label: string }) {
      const [count, setCount] = React.useState(0);
      return (
        <Pressable testID="add" onPress={() => setCount((n) => n + 1)}>
          <Text testID="count">{`${label} ${count}`}</Text>
        </Pressable>
      );
    }
    const tree = (label: string | null) => (
      <PortalHost>
        {label === null ? null : (
          <Portal>
            <Counter label={label} />
          </Portal>
        )}
      </PortalHost>
    );
    const view = render(tree('um'));
    fireEvent.click(screen.getByTestId('add'));
    expect(screen.getByTestId('count')).toHaveTextContent('um 1');
    view.rerender(tree('dois'));
    expect(screen.getByTestId('count')).toHaveTextContent('dois 1');
    view.rerender(tree(null));
    expect(view.container).not.toHaveTextContent('dois');
    expect(layer()).toBeNull();
  });

  it('keeps portals in the order they mounted, and draws a nested one', () => {
    render(
      <PortalHost>
        <Portal>
          <Text>primeiro </Text>
          <Portal>
            <Text>dentro</Text>
          </Portal>
        </Portal>
        <Portal>
          <Text>segundo </Text>
        </Portal>
      </PortalHost>,
    );
    const text = (layer() as HTMLElement).textContent;
    expect(text).toContain('dentro');
    expect(text?.indexOf('primeiro')).toBeLessThan(text?.indexOf('segundo') ?? -1);
  });

  it('keeps the theme of where it is written', () => {
    render(
      <UiProvider theme={{ mode: 'light' }}>
        <PortalHost>
          <UiProvider theme={{ mode: 'dark' }}>
            <Portal>
              <ModeProbe id="mode" />
            </Portal>
          </UiProvider>
        </PortalHost>
      </UiProvider>,
    );
    expect(screen.getByTestId('mode')).toHaveTextContent('dark');
  });

  it('renders in place with disablePortal, with no warning', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(
      <PortalHost>
        <View testID="here">
          <Portal disablePortal>
            <Text>aqui</Text>
          </Portal>
        </View>
      </PortalHost>,
    );
    expect(screen.getByTestId('here')).toHaveTextContent('aqui');
    expect(layer()).toBeNull();
    expect(warn).not.toHaveBeenCalled();
  });

  it('renders in place and warns once when no host is mounted', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const tree = (label: string) => (
      <View testID="here">
        <Portal container={null}>
          <Text>{label}</Text>
        </Portal>
      </View>
    );
    const view = render(tree('sem host'));
    view.rerender(tree('ainda sem'));
    expect(screen.getByTestId('here')).toHaveTextContent('ainda sem');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('PortalHost'));
  });
});
