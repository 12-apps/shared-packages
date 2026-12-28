'use client';

import { useCallback, useMemo, useRef } from 'react';

import type { CepAddress } from '../../CepField/CepField.base';
import { useFormContext } from '../FormContext';
import type { CepFills, CepPart } from './Fields.base';

const PARTS: readonly CepPart[] = ['street', 'neighborhood', 'city', 'state'];

/** Ownership-aware writes into sibling form fields. */
interface OwnedAutofill {
  /** Write what a CEP resolved to into the fields `fills` names. */
  handleResolved: (address: CepAddress) => void;
  /** Blank every field this hook still owns. */
  clearOwned: () => void;
}

/**
 * The honesty rule, in one place: this hook remembers exactly what it wrote,
 * writes only into fields that are empty or still hold its own value, and drops
 * the ownership record when it blanks one. That single invariant is what lets
 * autofill replace itself freely while never touching the user's typing.
 */
export function useOwnedAutofill(fills: CepFills | undefined): OwnedAutofill {
  const { values, setFieldValue } = useFormContext();
  // What we last auto-filled per target field, so a later lookup may replace
  // its own value while a manual edit is preserved.
  const autoFilledRef = useRef<Record<string, string>>({});
  // Read values at call time without making them a dependency of the callback.
  const valuesRef = useRef(values);
  valuesRef.current = values;

  const write = useCallback(
    (field: string, value: string) => {
      // `''` means "no value for this part".
      const current = (valuesRef.current[field] ?? '').trim();
      const ours = autoFilledRef.current[field] === current;
      if (current !== '' && !ours) return;
      setFieldValue(field, value);
      if (value) {
        autoFilledRef.current[field] = value;
      } else {
        delete autoFilledRef.current[field];
      }
    },
    [setFieldValue],
  );

  const clearOwned = useCallback(() => {
    // Object.keys snapshots, so `write` may delete entries as we iterate.
    for (const field of Object.keys(autoFilledRef.current)) {
      write(field, '');
    }
  }, [write]);

  const handleResolved = useCallback(
    (address: CepAddress) => {
      if (!fills) return;
      // Every mapped part is written on EVERY resolve, absent ones as ''. A
      // "CEP geral" (a small município's catch-all) carries no logradouro, so
      // skipping absent parts would leave the previous CEP's street here.
      for (const part of PARTS) {
        const field = fills[part];
        if (field) write(field, address[part] ?? '');
      }
    },
    [fills, write],
  );

  return useMemo(() => ({ handleResolved, clearOwned }), [handleResolved, clearOwned]);
}
