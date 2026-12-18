/**
 * A host for the CEP doubt's suites: plain state for the address, the doubt's
 * hook mounted in the host's flow, the warning drawn from it, and the host's
 * save asking `confirmSave`. Every port is a scripted function, so nothing
 * reaches a network.
 */
import { useState, type JSX } from 'react';
import { vi } from 'vitest';

import type { LookupResult, PostalAddress } from '../../core/types';
import type { DoubtCheckMode, PostalCodeCheckWords, PostalCodeConfig, PostalCodeReport } from '../config';
import { createWebPostalCode } from '../create-web-postal-code';
import { tickNoPostalCode, type NoPostalCodeChoice } from '../required';
import type { PostalCodeAddress } from '../types';
import { PREFIX, WORDS } from './harness';
import { STAFF, type Search } from './staff-harness';

export const CHECK_WORDS: PostalCodeCheckWords = {
  mismatch: (code, street, town) => `Code ${code} is ${street ?? 'a street'}, ${town ?? 'a town'}: not the street typed.`,
  saveDoubt: (code, street) => `Code ${code} is ${street ?? 'another street'}: save again to keep it.`,
  findPostalCode: 'Find this street’s code',
  clearPostalCode: 'Erase the code',
  otherStreets: 'Another street, same name:',
  notFound: 'No code found for this street.',
};

export const PAULISTA: PostalAddress = {
  postalCode: '01310100',
  street: 'Avenida Paulista',
  neighborhood: 'Bela Vista',
  city: 'São Paulo',
  state: 'SP',
};

/** The doorstep with the street retyped to another town's: the code no longer fits. */
export const RETYPED: PostalCodeAddress = {
  postalCode: '01310-100',
  street: 'Rua Dom Pedro II',
  number: '100',
  neighborhood: 'Centro',
  city: 'Guarulhos',
  state: 'SP',
};

export const lookupPaulista = (): ReturnType<typeof vi.fn<(code: string) => Promise<LookupResult>>> =>
  vi.fn(async () => ({ status: 'found', address: PAULISTA }) as const);

interface CheckHostProps {
  readonly initial: PostalCodeAddress;
  readonly lookup?: PostalCodeConfig['lookup'];
  readonly search?: Search;
  readonly report?: PostalCodeReport;
  /** Omitted: the config carries no `doubtCheck` at all. */
  readonly mode?: DoubtCheckMode;
  readonly armed?: boolean;
  /** The host mounts the warning without the doubt. */
  readonly withDoubt?: boolean;
  readonly saved?: () => void;
  /** Also draw the required field (the block's own help and failure line) beside the doubt. */
  readonly withField?: boolean;
}

const FIELDS = ['street', 'neighborhood', 'city', 'state', 'number'] as const;

export function CheckHost({
  initial,
  lookup = lookupPaulista(),
  search = vi.fn(async () => ({ status: 'found', candidates: [], city: 'Guarulhos', state: 'SP' }) as const),
  report = vi.fn(),
  mode,
  armed = true,
  withDoubt = true,
  saved,
  withField = false,
}: CheckHostProps): JSX.Element {
  const [draft, setDraft] = useState(initial);
  const [choice, setChoice] = useState<NoPostalCodeChoice | null>(null);
  const [verdict, setVerdict] = useState('');
  const [{ PostalCodeCheck, PostalCodeField, usePostalCodeDoubt }] = useState(() =>
    createWebPostalCode({
      country: 'BR',
      lookup,
      words: WORDS,
      testIdPrefix: PREFIX,
      searchByStreet: search,
      report,
      staffWords: STAFF,
      checkWords: CHECK_WORDS,
      ...(mode === undefined ? {} : { doubtCheck: mode }),
    }),
  );
  const doubt = usePostalCodeDoubt({ address: draft, armed });
  const save = async (): Promise<void> => {
    const answer = await doubt.confirmSave();
    setVerdict(answer);
    if (answer === 'go') saved?.();
  };
  return (
    <form>
      {withField ? (
        <PostalCodeField
          debounceMs={0}
          {...(doubt.named === null ? {} : { tone: 'warning' as const })}
          address={draft}
          onAddressChange={(patch) => setDraft((current) => ({ ...current, ...patch }))}
          required
          allowNoPostalCode
          noPostalCode={choice}
          onNoPostalCodeChange={setChoice}
        />
      ) : null}
      <PostalCodeCheck
        address={draft}
        onAddressChange={(patch) => setDraft((current) => ({ ...current, ...patch }))}
        {...(withDoubt ? { doubt } : {})}
      />
      <output data-testid="cep">{draft.postalCode}</output>
      <output data-testid="bairro">{draft.neighborhood}</output>
      <output data-testid="pending">{String(doubt.pending)}</output>
      <output data-testid="verdict">{verdict}</output>
      <input data-testid={`${PREFIX}-postal-code`} aria-label="postal code" value={draft.postalCode} onChange={(event) => setDraft((current) => ({ ...current, postalCode: event.target.value }))} />
      {FIELDS.map((name) => (
        <input
          key={name}
          aria-label={name}
          data-testid={`${PREFIX}-${name}`}
          value={draft[name]}
          onChange={(event) => setDraft((current) => ({ ...current, [name]: event.target.value }))}
        />
      ))}
      <button
        type="button"
        data-testid="tick"
        onClick={() => {
          const next = tickNoPostalCode(draft, choice?.ticked !== true, choice);
          setChoice(next.choice);
          setDraft((current) => ({ ...current, ...next.patch }));
        }}
      >
        no code
      </button>
      <button type="button" data-testid="save" onClick={() => void save()}>
        save
      </button>
    </form>
  );
}
