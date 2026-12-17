/**
 * A form that holds an address the way a host does (plain state), with the
 * field and plain inputs for the fields a lookup fills, under one test-id
 * prefix. Shared by the React suites.
 */
import { fireEvent, screen } from '@testing-library/react';
import { useState, type JSX } from 'react';

import type { LookupResult, PostalAddress } from '../../core/types';
import type { PostalCodeConfig, PostalCodeWords } from '../config';
import { createWebPostalCode } from '../create-web-postal-code';
import type { PostalCodeAddress, PostalCodeAddressPatch, PostalCodeEditSource, PostalCodeFieldProps } from '../types';

export const PREFIX = 'place';

export const WORDS: PostalCodeWords = {
  label: 'Postal code',
  placeholder: '00000-000',
  loading: 'Looking the address up',
  found: 'Address filled from the postal code',
  notFound: 'No address for this postal code',
  failed: 'Could not look it up now: type the address',
};

export const EMPTY: PostalCodeAddress = {
  postalCode: '',
  street: '',
  neighborhood: '',
  city: '',
  state: '',
  number: '',
};

const address = (postalCode: string, street: string, neighborhood: string, city: string, state: string): PostalAddress => ({
  postalCode,
  street,
  neighborhood,
  city,
  state,
});

export const ANSWERS: Record<string, PostalAddress> = {
  '31615250': address('31615250', 'Rua Padre Pedro Pinto', 'Venda Nova', 'Belo Horizonte', 'MG'),
  '31652360': address('31652360', 'Rua José Cesarino', 'Mantiqueira', 'Belo Horizonte', 'MG'),
  '01310100': address('01310100', 'Avenida Paulista', 'Bela Vista', 'São Paulo', 'SP'),
};

/** A lookup answering from `ANSWERS`, `notFound` otherwise. */
export const fromAnswers = async (code: string): Promise<LookupResult> => {
  const found = ANSWERS[code];
  return found ? { status: 'found', address: found } : { status: 'notFound' };
};

export interface FormProps extends Partial<Omit<PostalCodeFieldProps, 'address' | 'onAddressChange'>> {
  readonly initial: PostalCodeAddress;
  readonly lookup: PostalCodeConfig['lookup'];
  /** A whole address the HOST puts in place (a customer picked from a list). */
  readonly swapTo?: PostalCodeAddress;
  /** Another field that holds the cursor: the person moved on. */
  readonly elsewhere?: boolean;
  readonly focusNumber?: () => void;
  readonly onChange?: (patch: PostalCodeAddressPatch, source: PostalCodeEditSource) => void;
}

const FIELDS = ['street', 'neighborhood', 'city', 'state', 'number'] as const;

export function Form({ initial, lookup, swapTo, elsewhere = false, focusNumber, onChange, ...field }: FormProps): JSX.Element {
  const [draft, setDraft] = useState(initial);
  const [{ PostalCodeField }] = useState(() =>
    createWebPostalCode({ country: 'BR', lookup, words: WORDS, testIdPrefix: PREFIX, focusNumber }),
  );
  return (
    <form>
      <PostalCodeField
        debounceMs={0}
        {...field}
        address={draft}
        onAddressChange={(patch, source) => {
          onChange?.(patch, source);
          setDraft((current) => ({ ...current, ...patch }));
        }}
      />
      {FIELDS.map((name) => (
        <input
          key={name}
          aria-label={name}
          data-testid={`${PREFIX}-${name}`}
          value={draft[name]}
          onChange={(event) => setDraft((current) => ({ ...current, [name]: event.target.value }))}
        />
      ))}
      {swapTo ? (
        <button type="button" onClick={() => setDraft(swapTo)}>
          swap
        </button>
      ) : null}
      {elsewhere ? <input aria-label="elsewhere" autoFocus data-testid="elsewhere" /> : null}
    </form>
  );
}

export function value(field: string): string {
  return (screen.getByTestId(`${PREFIX}-${field}`) as HTMLInputElement).value;
}

export function type(field: string, text: string): void {
  fireEvent.change(screen.getByTestId(`${PREFIX}-${field}`), { target: { value: text } });
}
