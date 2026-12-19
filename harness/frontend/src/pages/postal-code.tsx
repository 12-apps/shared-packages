import { useEffect, useMemo, useState, type ChangeEvent, type JSX } from 'react';

import type { LookupResult, PostalAddress, PostalCodeCandidate, StreetSearchResult } from '@12-apps/postal-code';
import { postalCodeManifest } from '@12-apps/postal-code/manifest';
import { postalCodeWebManifest } from '@12-apps/postal-code/manifest/web';
import type {
  NoPostalCodeChoice,
  PostalCodeAddress,
  PostalCodeCheckProps,
  PostalCodeCheckWords,
  PostalCodeDoubt,
  PostalCodeReport,
  PostalCodeStaffWordsInput,
  PostalCodeStreetQuery,
  PostalCodeWords,
  WebPostalCodeFieldProps,
} from '@12-apps/postal-code/react';
import { Button } from '@12-apps/ui/form/Button';
import { FormControl } from '@12-apps/ui/form/Form';
import { Input } from '@12-apps/ui/form/Input/outlined';
import { Box } from '@12-apps/ui/layout/Box';
import CssBaseline from '@12-apps/ui/mui/CssBaseline';
import { ThemeProvider, createTheme } from '@12-apps/ui/mui/styles';
import { Text } from '@12-apps/ui/typography/Text';

import { webWiringHost } from '../wiring-web';
import { NarrowRow } from './postal-code-narrow-row';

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
 * `?form=staff` draws the staff form (FUT-7335): the code is required, the
 * street search runs by itself once a street and a town sit still, and "no
 * postal code" is offered. The search is the host's port too, answered from a
 * table by street (the town is preset to Belo Horizonte/MG):
 *
 * | street               | answer |
 * |----------------------|--------|
 * | Rua Sete             | two codes, listed for a pick |
 * | Rua Padre Pedro Pinto| one code of that street: filled |
 * | Rua Nenhuma          | no code: the help line stays |
 * | Rua Limite           | refused by the host's budget (limited) |
 * | Rua Falha            | failed (http): reported |
 * | Rua Lenta            | never answers: the search stays on |
 *
 * `&street=<name>` presets the street, so a run gate reaches each state
 * without typing; the reports the port received are counted on the page.
 *
 * `&search=onRequest` swaps the automatic search for the "A pedido" step
 * (FUT-7366): a trailing button opens it, a bottom sheet under 600 px and an
 * inline panel above; `&street=` presets the street the step starts with.
 * `?form=doubt` draws the CEP doubt (FUT-7349) under a plain field: the code
 * and the street come preset (`&code=`, `&street=`), and `&check=live|onSave`
 * picks when it is asked. The code `01310100` names Avenida Paulista in São
 * Paulo, so beside a street of Belo Horizonte it is in doubt; `99999999` found
 * nothing, `00000000` failed, and neither is ever held. The page is a fresh
 * load per mode (the mode is read once, at module scope, as a host's config is).
 * The street search answers from the table above; "Save" asks the doubt.
 *
 * `&layout=above` (on the shopper form or `form=staff`) draws the code with its
 * label above the box and one reserved status line (`labelPlacement="above"`,
 * `statusReserveLines={1}`, FUT-7554), in a 240 px column beside a plain field
 * whose label sits above its box too (`place-neighbour`): the two boxes' tops
 * line up, and a line that wraps in the narrow column grows the slot.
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
  '01310100': { postalCode: '01310100', street: 'Avenida Paulista', neighborhood: 'Bela Vista', city: 'São Paulo', state: 'SP' },
};

/** `live` or `onSave`: read once, at module scope, as a host's config is. */
const DOUBT_CHECK = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('check') === 'onSave' ? 'onSave' : 'live';

const CHECK_WORDS: PostalCodeCheckWords = {
  mismatch: (code, street, town) => `Postal code ${code} is ${street ?? 'another street'}${town === null ? '' : `, ${town}`}.`,
  saveDoubt: (code, street) => `Postal code ${code} is ${street ?? 'another street'}: save again to keep it.`,
  findPostalCode: 'Find this street’s code',
  clearPostalCode: 'Erase the code',
  otherStreets: 'Another street, same name:',
  notFound: 'No postal code found.',
};

const ANSWER_DELAY_MS = 600;

const STAFF_WORDS: PostalCodeStaffWordsInput = {
  requiredLabel: 'Postal code (required)',
  help: 'The courier needs it: type it or the street.',
  searching: 'Looking up the code…',
  filled: 'Postal code filled from the street',
  pickPostalCode: 'Which postal code is the door on?',
  noPostalCode: 'Save without a postal code',
  noPostalCodeWarning: 'Without a postal code, the courier will not carry this order.',
  searchFailed: 'Lookup failed: type the code.',
  limited: 'Too many lookups: type the code.',
  dontKnowPostalCode: 'Find it',
  searchTitle: 'Find the postal code by street',
  close: 'Close the search',
  street: 'Street',
  town: 'Town',
  search: 'Search',
  pick: 'Which of these is the door’s postal code?',
  none: 'No postal code found for this street',
  filledFromStreet: 'Postal code filled from the street',
  noPostalCodeOn: 'Saved without a postal code',
  typePostalCode: 'Type it',
};

const row = (postalCode: string, street: string, stretch: string | null, neighborhood: string): PostalCodeCandidate => ({
  postalCode,
  street,
  stretch,
  neighborhood,
  city: 'Belo Horizonte',
  state: 'MG',
});

const STREETS: Readonly<Record<string, StreetSearchResult>> = {
  'rua sete': {
    status: 'found',
    candidates: [row('31615100', 'Rua Sete', '(até 500/501)', 'Venda Nova'), row('31615200', 'Rua Sete', 'de 502/503 ao fim', 'Mantiqueira')],
    city: 'Belo Horizonte',
    state: 'MG',
  },
  'rua padre pedro pinto': {
    status: 'found',
    candidates: [row('31615250', 'Rua Padre Pedro Pinto', null, 'Venda Nova')],
    city: 'Belo Horizonte',
    state: 'MG',
  },
  'rua nenhuma': { status: 'found', candidates: [], city: 'Belo Horizonte', state: 'MG' },
  'rua limite': { status: 'failed', reason: 'limited', city: null, state: null },
  'rua falha': { status: 'failed', reason: 'http', city: null, state: null },
};

function searchByStreet(query: PostalCodeStreetQuery): Promise<StreetSearchResult> {
  const street = query.street.toLowerCase();
  if (street === 'rua lenta') return new Promise<StreetSearchResult>(() => undefined);
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve(STREETS[street] ?? { status: 'found', candidates: [], city: null, state: null });
    }, ANSWER_DELAY_MS);
  });
}

/** The host's report port: counted on the page, never sent anywhere. */
const reports = new EventTarget();
const report: PostalCodeReport = () => {
  reports.dispatchEvent(new Event('report'));
};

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

/**
 * `&search=onRequest` is read when the page loads (the package is adopted once):
 * it swaps the automatic search for the "A pedido" step (FUT-7366).
 */
const ON_REQUEST = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('search') === 'onRequest';

/** `&words=long` / `&words=admin`: the trigger's words as long as a host's real ones; `&words=longhelp`: a staff help line that wraps in 240 px. */
const WORDS_KIND = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('words');
const TRIGGER_WORDS: Record<string, Partial<Pick<PostalCodeStaffWordsInput, 'dontKnowPostalCode' | 'typePostalCode' | 'help'>>> = {
  longhelp: { help: 'The courier needs the postal code to carry this order: type it here, or find it by the street name.' },
  long: { dontKnowPostalCode: 'I do not know the postal code', typePostalCode: 'Type the postal code instead' },
  admin: { dontKnowPostalCode: 'Não sei o CEP', typePostalCode: 'Digitar o CEP' },
};

const { surface } = webWiringHost.adoptWeb({
  manifest: postalCodeManifest,
  web: postalCodeWebManifest,
  bindings: {
    surface: {
      config: {
        country: 'BR',
        lookup,
        words: WORDS,
        testIdPrefix: 'place',
        searchByStreet,
        report,
        ...(ON_REQUEST ? { streetSearch: 'onRequest' as const } : {}),
        staffWords: { ...STAFF_WORDS, ...(TRIGGER_WORDS[WORDS_KIND ?? ''] ?? {}) },
        checkWords: CHECK_WORDS,
        doubtCheck: DOUBT_CHECK,
      },
    },
  },
});

const { PostalCodeField, PostalCodeCheck, usePostalCodeDoubt } = surface as {
  PostalCodeField: (props: WebPostalCodeFieldProps) => JSX.Element;
  PostalCodeCheck: (props: PostalCodeCheckProps) => JSX.Element | null;
  usePostalCodeDoubt: (input: { address: PostalCodeAddress; armed: boolean }) => PostalCodeDoubt;
};

const EMPTY: PostalCodeAddress = { postalCode: '', street: '', neighborhood: '', city: '', state: '', number: '' };

const NEIGHBOURS: readonly { key: Exclude<keyof PostalCodeAddress, 'postalCode'>; label: string }[] = [
  { key: 'street', label: 'Street' },
  { key: 'number', label: 'Number' },
  { key: 'neighborhood', label: 'Neighbourhood' },
  { key: 'city', label: 'City' },
  { key: 'state', label: 'State' },
];

/** The marks a host's keyboard walks: on each listed code and on the box. */
const MARKS = { 'data-harness-stop': 'address' } as const;

function useReportCount(): number {
  const [reported, setReported] = useState(0);
  useEffect(() => {
    const count = (): void => setReported((n) => n + 1);
    reports.addEventListener('report', count);
    return () => reports.removeEventListener('report', count);
  }, []);
  return reported;
}

/** The code as the form places it: in the narrow label-above row with `layout`, else on its own. */
function PlacedField({
  layout,
  staff,
  address,
  warn,
  onAddressChange,
  noPostalCode,
  onNoPostalCodeChange,
  isPhone,
}: {
  readonly layout: boolean;
  readonly staff: boolean;
  readonly address: PostalCodeAddress;
  readonly warn: boolean;
  readonly onAddressChange: WebPostalCodeFieldProps['onAddressChange'];
  readonly noPostalCode: NoPostalCodeChoice | null;
  readonly onNoPostalCodeChange: (choice: NoPostalCodeChoice | null) => void;
  readonly isPhone: boolean;
}): JSX.Element {
  const field = (
    <PostalCodeField
      {...(layout ? { labelPlacement: 'above' as const, statusReserveLines: 1 } : {})}
      address={address}
      tone={warn ? 'warning' : undefined}
      onAddressChange={onAddressChange}
      {...(staff ? { required: true, allowNoPostalCode: true, noPostalCode, onNoPostalCodeChange, marks: MARKS, isPhone } : {})}
    />
  );
  return layout ? <NarrowRow>{field}</NarrowRow> : field;
}

function AddressForm({
  staff,
  doubt: withDoubt,
  street,
  code,
  isPhone,
  layout,
}: {
  readonly layout: boolean;
  readonly staff: boolean;
  readonly doubt: boolean;
  readonly street: string;
  readonly code: string;
  readonly isPhone: boolean;
}): JSX.Element {
  const [address, setAddress] = useState<PostalCodeAddress>(
    staff || withDoubt
      ? { ...EMPTY, postalCode: code, street, number: '45', neighborhood: 'Venda Nova', city: 'Belo Horizonte', state: 'MG' }
      : EMPTY,
  );
  const doubt = usePostalCodeDoubt({ address, armed: withDoubt });
  const [verdict, setVerdict] = useState('');
  const [noPostalCode, setNoPostalCode] = useState<NoPostalCodeChoice | null>(null);
  const reported = useReportCount();
  return (
    <Box gap={2} p={2} maxWidth={560} dataTestId="postal-code-page">
      <Text variant="heading" size="lg">{staff ? 'Customer address' : 'Delivery address'}</Text>
      <PlacedField
        layout={layout}
        staff={staff}
        address={address}
        warn={doubt.named !== null}
        onAddressChange={(patch) => setAddress((current) => ({ ...current, ...patch }))}
        noPostalCode={noPostalCode}
        onNoPostalCodeChange={setNoPostalCode}
        isPhone={isPhone}
      />
      {withDoubt ? (
        <PostalCodeCheck
          address={address}
          onAddressChange={(patch) => setAddress((current) => ({ ...current, ...patch }))}
          doubt={doubt}
        />
      ) : null}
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
      {withDoubt ? (
        <Box gap={1}>
          <Button
            dataTestId="doubt-save"
            onClick={() => {
              void doubt.confirmSave().then((answer) => setVerdict(answer === 'go' ? 'Saved' : 'Held'));
            }}
          >
            Save
          </Button>
          <Text size="sm" dataTestId="doubt-verdict">
            {verdict}
          </Text>
        </Box>
      ) : null}
      {staff || withDoubt ? (
        <Text size="sm" dataTestId="postal-code-reports">
          {`Reports sent: ${String(reported)}`}
        </Text>
      ) : null}
    </Box>
  );
}

export function PostalCodePage(): JSX.Element {
  const query = new URLSearchParams(window.location.hash.split('?')[1] ?? '');
  const dark = query.get('mode') === 'dark';
  const form = (
    <AddressForm
      staff={query.get('form') === 'staff'}
      doubt={query.get('form') === 'doubt'}
      street={query.get('street') ?? ''}
      code={query.get('code') ?? ''}
      isPhone={window.innerWidth < 600}
      layout={query.get('layout') === 'above'}
    />
  );
  const theme = useMemo(() => (dark ? createTheme({ palette: { mode: 'dark' } }) : null), [dark]);
  return theme ? (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {form}
    </ThemeProvider>
  ) : (
    form
  );
}
