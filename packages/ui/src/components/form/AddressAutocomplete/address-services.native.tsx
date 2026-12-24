import * as React from 'react';

import type { AddressServices } from './AddressAutocomplete.types.native';
import { seenThrough, type InlineLevel } from '../../../platform/inline-level';

const AddressServicesContext = React.createContext<AddressServices | null>(null);

export interface AddressServicesProviderProps {
  /** The app's own calls. */
  services: AddressServices;
  children?: React.ReactNode;
}

/** Binds every `AddressAutocomplete` below to the app's address provider. Mount it once, at the root. */
export function AddressServicesProvider({ services, children }: AddressServicesProviderProps): React.JSX.Element {
  return <AddressServicesContext.Provider value={services}>{children}</AddressServicesContext.Provider>;
}
(AddressServicesProvider as InlineLevel).inlineLevel = seenThrough;

/** The bound services, or `null` where the app bound none. */
export const useAddressServices = (): AddressServices | null => React.useContext(AddressServicesContext);
