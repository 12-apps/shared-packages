import { useMemo, useState, type ChangeEvent, type JSX } from 'react';

import type { LookupResult, PostalAddress } from '@12-apps/postal-code';
import { postalCodeManifest } from '@12-apps/postal-code/manifest';
import { postalCodeWebManifest } from '@12-apps/postal-code/manifest/web';
import type { PostalCodeAddress, PostalCodeFieldProps, PostalCodeWords } from '@12-apps/postal-code/react';
import { FormControl } from '@12-apps/ui/form/Form';
import { Input } from '@12-apps/ui/form/Input/outlined';
import { Box } from '@12-apps/ui/layout/Box';
import CssBaseline from '@12-apps/ui/mui/CssBaseline';
import { ThemeProvider, createTheme } from '@12-apps/ui/mui/styles';
import { Text } from '@12-apps/ui/typography/Text';

import { webWiringHost } from '../wiring-web';

/**
 * `@12-apps/postal-code`'s web field (FUT-7334), adopted through the wiring
 * consumer and placed in an address form the way a host places it: the host
 * holds the address, the field fills street, neighbourhood, city and state
 * from the answer, and the cursor moves to the number.
 *
 * The lookup is the HOST's port, so the page answers it from a fixed table
 * after a short wait rather than over the network: a harness page must not
 * call a postal service to render. Each outcome has a code of its own, so a
 * run gate reaches every state by typing:
 *
 * | code      | answer |
 * |-----------|--------|
 * | 31615250  | found (Rua Padre Pedro Pinto) |
 * | 31652360  | found (Rua José Cesarino) |
 * | 99999999  | notFound |
 * | 00000000  | failed (network) |
 * | 22222222  | never answers: the field stays loading |
 *
 * `?mode=dark` wraps the page in the dark palette, so a run gate shoots both.
 */
const WORDS: PostalCodeWords = {
  label: 'Postal code',
  placeholder: '00000-000',
  loading: 'Looking the address up',
  found: 'Address filled from the postal code',
  notFound: 'No address for this postal code: type it below',
  failed: 'Could not look it up now: type the address',
};

const at = (postalCode: string, street: string, neighborhood: string): PostalAddress => ({
  postalCode,
  street,
  neighborhood,
  city: 'Belo Horizonte',
  state: 'MG',
});

const ANSWERS: Readonly<Record<string, PostalAddress>> = {
  '31615250': at('31615250', 'Rua Padre Pedro Pinto', 'Venda Nova'),
  '31652360': at('31652360', 'Rua José Cesarino', 'Mantiqueira'),
};

const ANSWER_DELAY_MS = 600;

function lookup(code: string): Promise<LookupResult> {
  if (code === '22222222') return new Promise<LookupResult>(() => undefined);
  return new Promise((resolve) => {
    setTimeout(() => {
      const found = ANSWERS[code];
      if (found) resolve({ status: 'found', address: found });
      else if (code === '00000000') resolve({ status: 'failed', reason: 'network' });
      else resolve({ status: 'notFound' });
    }, ANSWER_DELAY_MS);
  });
}

const { surface } = webWiringHost.adoptWeb({
  manifest: postalCodeManifest,
  web: postalCodeWebManifest,
  bindings: {
    surface: { config: { country: 'BR', lookup, words: WORDS, testIdPrefix: 'place' } },
  },
});

const { PostalCodeField } = surface as {
  PostalCodeField: (props: PostalCodeFieldProps) => JSX.Element;
};

const EMPTY: PostalCodeAddress = { postalCode: '', street: '', neighborhood: '', city: '', state: '', number: '' };

const NEIGHBOURS: readonly { key: Exclude<keyof PostalCodeAddress, 'postalCode'>; label: string }[] = [
  { key: 'street', label: 'Street' },
  { key: 'number', label: 'Number' },
  { key: 'neighborhood', label: 'Neighbourhood' },
  { key: 'city', label: 'City' },
  { key: 'state', label: 'State' },
];

function AddressForm(): JSX.Element {
  const [address, setAddress] = useState<PostalCodeAddress>(EMPTY);
  return (
    <Box gap={2} p={2} maxWidth={560} dataTestId="postal-code-page">
      <Text variant="heading" size="lg">
        Delivery address
      </Text>
      <PostalCodeField
        address={address}
        onAddressChange={(patch) => setAddress((current) => ({ ...current, ...patch }))}
      />
      {NEIGHBOURS.map(({ key, label }) => (
        <FormControl key={key} fullWidth>
          <Input
            id={`place-${key}`}
            label={label}
            value={address[key]}
            onChange={(event: ChangeEvent<HTMLInputElement>) =>
              setAddress((current) => ({ ...current, [key]: event.target.value }))
            }
            data-testid={`place-${key}`}
          />
        </FormControl>
      ))}
    </Box>
  );
}

export function PostalCodePage(): JSX.Element {
  const dark = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('mode') === 'dark';
  const theme = useMemo(() => (dark ? createTheme({ palette: { mode: 'dark' } }) : null), [dark]);
  return theme ? (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <AddressForm />
    </ThemeProvider>
  ) : (
    <AddressForm />
  );
}
