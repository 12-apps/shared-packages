import { Screen } from '@12-apps/ui/layout/Screen';
import { Stack } from '@12-apps/ui/layout/Stack';
import { UiProvider } from '@12-apps/ui/provider';
import * as React from 'react';
import { useColorScheme } from 'react-native';

import { CameraSection } from './CameraSections';
import { FeatureFlagsSection } from './FeatureFlagsSection';
import { Gallery, OverlaySections } from './Gallery';

/** A query on the web export, `?mode=dark` or `?view=overlays`; a device has no `location`. */
function queryParam(name: string): string | null {
  const search = (globalThis as { location?: { search?: string } }).location?.search ?? '';
  return new URLSearchParams(search).get(name);
}

/**
 * Exercise the published screen boundary and every native component through
 * Metro. The scheme is the system's, unless `?mode=dark` or `?mode=light`
 * asks for one (a spec shoots the gallery in both). `?view=overlays` renders
 * the overlay sections alone, so a viewport-sized shot holds them, and
 * `?view=camera` the QrCamera section alone, so the gallery never asks for
 * the camera. `?view=feature-flags` renders the management screen of
 * `@12-apps/feature-flags/react`.
 */
export function App(): React.JSX.Element {
  const system = useColorScheme() === 'dark' ? 'dark' : 'light';
  const asked = queryParam('mode');
  const mode = asked === 'dark' || asked === 'light' ? asked : system;
  const theme = React.useMemo(() => ({ mode }) as const, [mode]);
  return (
    <UiProvider theme={theme}>
      <Screen dataTestId="app-root" p={2} gap={3}>
        {queryParam('view') === 'overlays' ? (
          <Stack gap={3} testID="gallery-overlays">
            <OverlaySections />
          </Stack>
        ) : queryParam('view') === 'camera' ? (
          <CameraSection />
        ) : queryParam('view') === 'feature-flags' ? (
          <FeatureFlagsSection />
        ) : (
          <Gallery />
        )}
      </Screen>
    </UiProvider>
  );
}
