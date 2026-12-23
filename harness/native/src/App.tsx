import { SonnerProvider } from '@12-apps/ui/feedback/Sonner';
import { ToastContainer, ToastProvider } from '@12-apps/ui/feedback/Toast';
import { Screen } from '@12-apps/ui/layout/Screen';
import { Stack } from '@12-apps/ui/layout/Stack';
import { UiProvider } from '@12-apps/ui/provider';
import * as React from 'react';
import { useColorScheme, View } from 'react-native';

import { CameraSection } from './CameraSections';
import { EmailPreviewsSection } from './EmailPreviewsSection';
import { FormKinds } from './FormKinds';
import { Gallery, OverlaySections } from './Gallery';
import { IntegrationLogView } from './IntegrationLogView';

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
 * the camera. `?view=form-kinds` renders the children of an inline form one by
 * one, `&open=dialog` with that overlay open. `?view=integration-log` renders
 * the diagnostics screen of `@12-apps/integration-log-ui` alone, and
 * `?view=email-previews` the mail preview page of
 * `@12-apps/notifications/email/previews/react`. The toast container and the Sonner provider are written in the
 * root view, around or beside the `Screen`, as an app writes them.
 */
export function App(): React.JSX.Element {
  const system = useColorScheme() === 'dark' ? 'dark' : 'light';
  const asked = queryParam('mode');
  const mode = asked === 'dark' || asked === 'light' ? asked : system;
  const theme = React.useMemo(() => ({ mode }) as const, [mode]);
  return (
    <UiProvider theme={theme}>
      <ToastProvider>
        <View style={{ flex: 1 }}>
          <SonnerProvider dismissLabel="Fechar aviso" hiddenCountLabel={(count) => `Mais ${count}`}>
            <Screen dataTestId="app-root" p={2} gap={3}>
              {queryParam('view') === 'overlays' ? (
                <Stack gap={3} testID="gallery-overlays">
                  <OverlaySections />
                </Stack>
              ) : queryParam('view') === 'camera' ? (
                <CameraSection />
              ) : queryParam('view') === 'form-kinds' ? (
                <FormKinds open={queryParam('open')} />
              ) : queryParam('view') === 'integration-log' ? (
                <IntegrationLogView />
              ) : queryParam('view') === 'email-previews' ? (
                <EmailPreviewsSection />
              ) : (
                <Gallery />
              )}
            </Screen>
          </SonnerProvider>
          <ToastContainer position="bottom-center" closeLabel="Fechar aviso" />
        </View>
      </ToastProvider>
    </UiProvider>
  );
}
