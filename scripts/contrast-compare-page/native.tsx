// The native frame, through react-native-web: the same providers as
// packages/ui/.storybook-native/preview.tsx, plus the insets a device hands over.
import React from "react";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

import { AddressServicesProvider } from "@tree/components/form/AddressAutocomplete/address-services.native";
import { mockAddressServices } from "@tree/components/form/AddressAutocomplete/mock-services.native";
import { NavigationProvider } from "@tree/components/navigation/Link/navigation-context";
import { UiProvider } from "@tree/provider/UiProvider.native";

const INSETS = { top: 0, right: 0, bottom: 0, left: 0 };
const HERE = { pathname: "/", search: "", hash: "" };
const stillRouter = { useNavigate: () => () => undefined, useLocation: () => HERE, useParams: () => ({}) };

export const Frame = ({ theme, children }) => (
  <SafeAreaInsetsContext.Provider value={INSETS}>
    <UiProvider theme={theme}>
      <NavigationProvider binding={stillRouter}>
        <AddressServicesProvider services={mockAddressServices}>
          <div style={{ background: theme.palette.background.default, minHeight: "100vh" }}>{children}</div>
        </AddressServicesProvider>
      </NavigationProvider>
    </UiProvider>
  </SafeAreaInsetsContext.Provider>
);
