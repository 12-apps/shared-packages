// The native frame, through react-native-web: the same providers as
// packages/ui/.storybook-native/preview.tsx, plus the insets a device hands over.
import React from "react";
import { createTheme, ThemeProvider } from "@mui/material/styles/index.js";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

import { AddressServicesProvider } from "@tree/components/form/AddressAutocomplete/address-services.native";
import { mockAddressServices } from "@tree/components/form/AddressAutocomplete/mock-services.native";
import { NavigationProvider } from "@tree/components/navigation/Link/navigation-context";
import { UiProvider } from "@tree/provider/UiProvider.native";

const INSETS = { top: 0, right: 0, bottom: 0, left: 0 };
const HERE = { pathname: "/", search: "", hash: "" };
const stillRouter = { useNavigate: () => () => undefined, useLocation: () => HERE, useParams: () => ({}) };

// Some stories lay a raw MUI `Paper` under the component. A device never draws it, and without
// this it stays white by night: the component would be read on a ground no screen gives it.
const storyTheme = ({ palette: { mode, background, text } }) =>
  createTheme({ palette: { mode, background: { default: background.default, paper: background.paper }, text } });

export const Frame = ({ theme, children }) => (
  <SafeAreaInsetsContext.Provider value={INSETS}>
    <ThemeProvider theme={storyTheme(theme)}>
      <UiProvider theme={theme}>
        <NavigationProvider binding={stillRouter}>
          <AddressServicesProvider services={mockAddressServices}>
            <div data-cc-frame="" style={{ background: theme.palette.background.default, minHeight: "100vh" }}>{children}</div>
          </AddressServicesProvider>
        </NavigationProvider>
      </UiProvider>
    </ThemeProvider>
  </SafeAreaInsetsContext.Provider>
);
