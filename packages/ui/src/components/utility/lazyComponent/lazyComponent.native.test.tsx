import { render, screen } from '@testing-library/react';
import { Component, Suspense, type ReactNode } from 'react';
import { Text } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { lazyComponent } from './lazyComponent.native';

/**
 * `lazyComponent` on React Native (FUT-7026): React's `lazy` alone. Metro
 * resolves the module from the one bundle, so there is no chunk to go stale
 * and no document to reload: a failure reaches the boundary as `lazy` reports it.
 */

class Catch extends Component<{ children: ReactNode }, { error: string | null }> {
  override state = { error: null as string | null };
  static getDerivedStateFromError(error: Error) {
    return { error: error.message };
  }
  override render() {
    return this.state.error === null ? this.props.children : <Text>{`caught: ${this.state.error}`}</Text>;
  }
}

afterEach(() => {
  vi.restoreAllMocks();
  window.sessionStorage.clear();
});

describe('lazyComponent (native)', () => {
  it('renders the component the loader resolves, behind the Suspense fallback', async () => {
    const Panel = lazyComponent(async () => ({ default: ({ label }: { label: string }) => <Text>{label}</Text> }));
    render(
      <Suspense fallback={<Text>loading</Text>}>
        <Panel label="mirror loaded" />
      </Suspense>,
    );
    expect(screen.getByText('loading')).toBeTruthy();
    expect(await screen.findByText('mirror loaded')).toBeTruthy();
  });

  it('hands a stale-looking failure to the boundary: no reload, no storage', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    const replace = vi.fn();
    vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, replace });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const failure = new Error('Failed to fetch dynamically imported module: /assets/mirror-Ab12.js');
    const Panel = lazyComponent(() => Promise.reject(failure));
    render(
      <Catch>
        <Suspense fallback={<Text>loading</Text>}>
          <Panel />
        </Suspense>
      </Catch>,
    );
    expect(await screen.findByText(`caught: ${failure.message}`)).toBeTruthy();
    expect(setItem).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
  });
});
