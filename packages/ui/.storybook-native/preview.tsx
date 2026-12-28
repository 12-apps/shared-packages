import type { Preview } from '@storybook/react-native-web-vite';
import React from 'react';

import { AddressServicesProvider } from '../src/components/form/AddressAutocomplete/address-services.native';
import { mockAddressServices } from '../src/components/form/AddressAutocomplete/mock-services.native';
import { Box } from '../src/components/layout/Box';
import type { NavigationBinding } from '../src/components/navigation/Link/Link.base';
import { NavigationProvider } from '../src/components/navigation/Link/navigation-context';
import { UiProvider } from '../src/provider/UiProvider.native';
import { createUiTheme } from '../src/tokens/theme';

/**
 * The native preview mounts the native `UiProvider` — no MUI theme, no
 * CssBaseline, no emotion — with the same brand seeds the web preview passes
 * to `createTheme`. The web preview's `#6366F1`/`#8B5CF6` pair IS
 * `DEFAULT_BRAND.light`, so a story renders the same colours on both sides.
 */
const light = createUiTheme({ mode: 'light' });
const dark = createUiTheme({ mode: 'dark' });

const STILL_LOCATION = { pathname: '/', search: '', hash: '' };
/** A router that goes nowhere: a crumb or a link with an address needs one bound, and no story moves. */
const stillRouter: NavigationBinding = {
  useNavigate: () => () => undefined,
  useLocation: () => STILL_LOCATION,
  useParams: () => ({}),
};

const preview: Preview = {
  parameters: {
    // No `argTypesRegex`: the native Button also answers `onPress`, and an
    // implicit action arg on it makes every shared `play` that clicks fail with
    // "implicit action arg while playing". The stories that need a spy pass
    // `fn()` explicitly, which is what Storybook 8+ asks for anyway.
    controls: { matchers: { color: /(background|color)$/i, date: /Date$/ } },
    options: { storySort: { method: 'alphabetical', order: ['Navigation', '*'], locales: 'en-US' } },
  },
  decorators: [
    (Story, context) => (
      <UiProvider theme={context.globals.theme === 'dark' ? dark : light}>
        <NavigationProvider binding={stillRouter}>
          {/* The web field answers its stories from canned places by itself; the native one asks the app. */}
          <AddressServicesProvider services={mockAddressServices}>
            {/* The web preview's CssBaseline paints the page; native has none, so a dark story's ink sat on white. */}
            <Box bg="default">
              <Story />
            </Box>
          </AddressServicesProvider>
        </NavigationProvider>
      </UiProvider>
    ),
  ],
  globalTypes: {
    theme: {
      name: 'Theme',
      description: 'Global theme for components',
      defaultValue: 'light',
      toolbar: { icon: 'circlehollow', items: ['light', 'dark'] },
    },
  },
};

export default preview;
