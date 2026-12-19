/**
 * A staff form for the required-block suites: the web field with a street
 * search, and plain inputs for the rest of the address, under the shared
 * prefix. The host keeps the address and the "no postal code" choice in plain
 * state, as a real form does.
 */
import { act } from '@testing-library/react';
import { useState, type JSX } from 'react';
import { vi } from 'vitest';

import type { LookupResult, PostalCodeCandidate, StreetSearchResult } from '../../core/types';
import type { PostalCodeConfig, PostalCodeReport, PostalCodeStaffWords, PostalCodeStaffWordsInput } from '../config';
import { createWebPostalCode } from '../create-web-postal-code';
import type { NoPostalCodeChoice } from '../required';
import type { PostalCodeMarks } from '../required-block';
import type { PostalCodeAddress, PostalCodeFieldProps } from '../types';
import { SETTLE_MS } from '../use-street-search';
import { EMPTY, PREFIX, WORDS } from './harness';

export const STAFF: PostalCodeStaffWords = {
  requiredLabel: 'Postal code *',
  help: 'The courier needs the postal code.',
  searching: 'Looking for the postal code…',
  filled: 'Postal code filled from the address.',
  pickPostalCode: 'Which of these is the door’s postal code?',
  noPostalCode: 'Save without postal code',
  noPostalCodeWarning: 'Without a postal code, the courier will not carry this order.',
  searchFailed: 'Could not look the postal code up now: type it.',
  limited: 'Too many lookups for now: type the postal code.',
};

/** The on-request step's words, on top of `STAFF`. */
export const STEP = {
  dontKnowPostalCode: 'I do not know the postal code',
  searchTitle: 'Find the postal code by street',
  close: 'Close the search',
  street: 'Street',
  town: 'Town',
  search: 'Search',
  pick: 'Which of these is the door’s postal code?',
  none: 'No postal code found for this street.',
  filledFromStreet: 'Postal code filled from the address.',
  noPostalCodeOn: 'Goes without a postal code.',
  typePostalCode: 'Type the postal code',
} as const;

/** A second set, as another host words it: the block shows whatever it is given. */
export const OTHER_STAFF: PostalCodeStaffWords = {
  requiredLabel: 'ZIP (required)',
  help: 'We need the ZIP.',
  searching: 'Searching…',
  filled: 'ZIP filled in.',
  pickPostalCode: 'Pick the ZIP',
  noPostalCode: 'No ZIP',
  noPostalCodeWarning: 'No ZIP: our own courier takes it.',
  searchFailed: 'Search failed.',
  limited: 'Search limited.',
};

export const DOOR: PostalCodeAddress = {
  ...EMPTY,
  street: 'Rua Sete',
  number: '45',
  neighborhood: 'Jardim Novo',
  city: 'São Paulo',
  state: 'SP',
};

export const candidate = (
  postalCode: string,
  street: string | null = 'Rua Sete',
  stretch: string | null = null,
): PostalCodeCandidate => ({
  postalCode,
  street,
  stretch,
  neighborhood: 'Jardim Novo',
  city: 'São Paulo',
  state: 'SP',
});

export const found = (candidates: PostalCodeCandidate[]): StreetSearchResult => ({
  status: 'found',
  candidates,
  city: 'São Paulo',
  state: 'SP',
});

export type Search = NonNullable<PostalCodeConfig['searchByStreet']>;

/** The postal-code lookup: no code of these suites is known, so a picked code changes nothing else. */
const NOT_FOUND = async (): Promise<LookupResult> => ({ status: 'notFound' });

interface StaffFormProps {
  readonly initial: PostalCodeAddress;
  readonly search?: Search;
  readonly report?: PostalCodeReport;
  readonly required?: boolean;
  readonly allowNoPostalCode?: boolean;
  readonly words?: PostalCodeStaffWordsInput;
  readonly isPhone?: boolean;
  readonly disabled?: boolean;
  readonly streetSearch?: PostalCodeConfig['streetSearch'];
  /** The host's mark on the field (the problem's sentence), once shown. */
  readonly error?: string;
  readonly marks?: PostalCodeMarks;
  readonly onFocusNumber?: () => void;
  /** The code lookup; every code is unknown by default. */
  readonly lookup?: PostalCodeConfig['lookup'];
  /** Inputs the host's form does not have. */
  readonly omit?: readonly (typeof FIELDS)[number][];
  /** Where the label goes and how many lines the status slot holds. */
  readonly layout?: Pick<PostalCodeFieldProps, 'labelPlacement' | 'statusReserveLines'>;
}

const FIELDS = ['street', 'neighborhood', 'city', 'state', 'number', 'complement'] as const;

export function StaffForm({
  initial,
  search,
  report = vi.fn(),
  required = true,
  allowNoPostalCode = true,
  words = STAFF,
  streetSearch,
  error,
  marks,
  onFocusNumber,
  isPhone,
  disabled,
  lookup = NOT_FOUND,
  omit = [],
  layout = {},
}: StaffFormProps): JSX.Element {
  const [draft, setDraft] = useState<PostalCodeAddress & { complement: string }>({ ...initial, complement: '' });
  const [choice, setChoice] = useState<NoPostalCodeChoice | null>(null);
  const [{ PostalCodeField }] = useState(() =>
    createWebPostalCode({
      country: 'BR',
      lookup,
      words: WORDS,
      testIdPrefix: PREFIX,
      ...(search ? { searchByStreet: search, report } : {}),
      ...(streetSearch ? { streetSearch } : {}),
      staffWords: words,
    }),
  );
  return (
    <form>
      <PostalCodeField
        debounceMs={0}
        address={draft}
        onAddressChange={(patch) => setDraft((current) => ({ ...current, ...patch }))}
        required={required}
        allowNoPostalCode={allowNoPostalCode}
        noPostalCode={choice}
        onNoPostalCodeChange={setChoice}
        {...(error === undefined ? {} : { error })}
        {...(marks === undefined ? {} : { marks })}
        {...(onFocusNumber === undefined ? {} : { onFocusNumber })}
        {...(isPhone === undefined ? {} : { isPhone })}
        {...(disabled === undefined ? {} : { disabled })}
        {...layout}
      />
      {FIELDS.filter((name) => !omit.includes(name)).map((name) => (
        <input
          key={name}
          aria-label={name}
          data-testid={`${PREFIX}-${name}`}
          value={draft[name]}
          onChange={(event) => setDraft((current) => ({ ...current, [name]: event.target.value }))}
        />
      ))}
    </form>
  );
}

/** A search answer the test releases when it chooses. */
export function deferred(): { promise: Promise<StreetSearchResult>; resolve: (value: StreetSearchResult) => void } {
  const releases: ((value: StreetSearchResult) => void)[] = [];
  const promise = new Promise<StreetSearchResult>((done) => {
    releases.push(done);
  });
  return { promise, resolve: (value) => releases.forEach((release) => release(value)) };
}

/** Let the promise chains run (fake timers: no `waitFor`). */
export async function flush(): Promise<void> {
  await act(async () => {
    for (let tick = 0; tick < 10; tick += 1) await Promise.resolve();
  });
}

/** Let the address settle, then let the search (and the lookup of a code it wrote) answer. */
export async function settle(): Promise<void> {
  await act(async () => {
    vi.advanceTimersByTime(SETTLE_MS);
  });
  await flush();
  await act(async () => {
    vi.advanceTimersByTime(1);
  });
  await flush();
}
