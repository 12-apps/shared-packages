import { useMemo, type JSX } from 'react';

import { tenantManifest } from '@12-apps/tenant/manifest';
import { tenantWebManifest } from '@12-apps/tenant/manifest/web';
import { Box } from '@12-apps/ui/layout/Box';
import CssBaseline from '@12-apps/ui/mui/CssBaseline';
import { createTheme, ThemeProvider } from '@12-apps/ui/mui/styles';

import { webWiringHost } from '../wiring-web';

/**
 * `@12-apps/tenant` — the network screen, adopted through the wiring
 * consumer's WEB half.
 *
 * A skeleton (FUT-8345): the screen draws one heading and nothing else. What
 * the host supplies is the flag (`isEnabled`, on here: a real host reads its
 * feature flag) and the words (`copy.heading`, required, no default). The
 * tree, the bulk write and their states arrive with the tickets after it.
 *
 * `?mode=dark` draws it on the dark palette, so a run gate shoots both.
 */
const { surface } = webWiringHost.adoptWeb({
  manifest: tenantManifest,
  web: tenantWebManifest,
  bindings: {
    surface: {
      config: {
        isEnabled: () => true,
        copy: { heading: 'Hello World' },
      },
    },
  },
});

const NetworkScreen = (surface as { NetworkScreen: () => JSX.Element | null }).NetworkScreen;

export function TenantNetworkPage(): JSX.Element {
  const dark = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('mode') === 'dark';
  const theme = useMemo(() => (dark ? createTheme({ palette: { mode: 'dark' } }) : null), [dark]);
  const screen = (
    <Box dataTestId="page-tenant-network">
      <NetworkScreen />
    </Box>
  );
  return theme ? (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {screen}
    </ThemeProvider>
  ) : (
    screen
  );
}
