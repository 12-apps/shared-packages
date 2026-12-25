import {
  AddressAutocomplete,
  AddressServicesProvider,
  type AddressPlace,
  type AddressPrediction,
  type AddressServices,
} from '@12-apps/ui/form/AddressAutocomplete';
import { PT_BR_ADDRESS_AUTOCOMPLETE_COPY } from '@12-apps/ui/pt-BR';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

const STREETS: AddressPrediction[] = [
  {
    place_id: 'paulista',
    description: 'Avenida Paulista, 1578 - Bela Vista, São Paulo - SP',
    structured_formatting: { main_text: 'Avenida Paulista, 1578', secondary_text: 'Bela Vista, São Paulo - SP' },
  },
  { place_id: 'augusta', description: 'Rua Augusta, 900 - Consolação, São Paulo - SP' },
];

const place = (formatted: string, route: string): AddressPlace => ({
  formatted,
  components: [
    { long_name: route, types: ['route'] },
    { long_name: 'São Paulo', types: ['locality'] },
  ],
  coordinates: { lat: -23.56, lng: -46.65 },
});

/** The host's half: its own provider, which knows two streets and may not say where the device is. */
const services: AddressServices = {
  getPredictions: ({ input }) =>
    Promise.resolve(STREETS.filter((street) => street.description.toLowerCase().includes(input.toLowerCase()))),
  getDetails: ({ place_id, description }) =>
    Promise.resolve(place(description, place_id === 'paulista' ? 'Avenida Paulista' : 'Rua Augusta')),
  reverseGeocode: () => Promise.resolve(null),
  getCurrentPosition: () => Promise.reject(new Error('The permission was refused.')),
};

export function AddressAutocompleteSection(): React.JSX.Element {
  const [told, setTold] = React.useState('-');
  return (
    <Section title="AddressAutocomplete" testID="section-address-autocomplete">
      <AddressServicesProvider services={services}>
        <AddressAutocomplete
          copy={PT_BR_ADDRESS_AUTOCOMPLETE_COPY}
          label="Endereço de entrega"
          getCurrentLocation
          onSelect={({ street, city }) => setTold(`${street}, ${city}`)}
        />
      </AddressServicesProvider>
      <Text testID="address-told">{told}</Text>
    </Section>
  );
}
