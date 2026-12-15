import { Screen } from '@12-apps/ui/layout/Screen';
import { Stack } from '@12-apps/ui/layout/Stack';
import { UiProvider } from '@12-apps/ui/provider';
import * as React from 'react';
import { useColorScheme } from 'react-native';

import { Gallery, OverlaySections } from './Gallery';

/**
 * `?view=overlays` renders the overlay sections alone, so a viewport-sized
 * shot holds them; a device (no `location`) renders the whole gallery.
 */
function viewFromUrl(): string | null {
  const search = (globalThis as { location?: { search?: string } }).location?.search ?? '';
  return new URLSearchParams(search).get('view');
}

/** Exercise the published screen boundary and every native component through Metro, in the system's scheme. */
export function App(): React.JSX.Element {
  const mode = useColorScheme() === 'dark' ? 'dark' : 'light';
  const theme = React.useMemo(() => ({ mode }) as const, [mode]);
  return (
    <UiProvider theme={theme}>
      <Screen dataTestId="app-root" p={2} gap={3}>
        {viewFromUrl() === 'overlays' ? (
          <Stack gap={3} testID="gallery-overlays">
            <OverlaySections />
          </Stack>
        ) : (
          <Gallery />
        )}
      </Screen>
    </UiProvider>
  );
}
