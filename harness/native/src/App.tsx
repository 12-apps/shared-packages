import { Screen } from '@12-apps/ui/layout/Screen';
import { UiProvider } from '@12-apps/ui/provider';
import * as React from 'react';

import { Gallery } from './Gallery';

/**
 * `?mode=dark` on the web export: a spec shoots the gallery in both modes. A
 * device has no query string, so it is light there.
 */
const mode = (): 'light' | 'dark' => {
  const search = (globalThis as { location?: { search?: string } }).location?.search ?? '';
  return new URLSearchParams(search).get('mode') === 'dark' ? 'dark' : 'light';
};

/** Exercise the published screen boundary and every native component through Metro. */
export function App(): React.JSX.Element {
  return (
    <UiProvider theme={{ mode: mode() }}>
      <Screen dataTestId="app-root" p={2} gap={3}>
        <Gallery />
      </Screen>
    </UiProvider>
  );
}
