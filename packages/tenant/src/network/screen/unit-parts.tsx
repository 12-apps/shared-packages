/**
 * What the two unit panels share: where each refusal of a unit write is
 * drawn, and their fields beyond the group panels' name and "where it sits".
 */
import { Input } from '@12-apps/ui/form/Input';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';
import { useRef, useState, type JSX } from 'react';

import type { TenantNetworkAnswer } from '../client-types';
import type { TenantNetworkAddressState } from './address-check';
import type { TenantNetworkCopy } from './copy';
import { unitProblemSpot } from './model';
import { refusalText } from './refusal-text';
import type { TenantNetworkUnitCopy } from './unit-copy';

/** The refusals of one unit write, by the spot each is drawn at. */
export interface UnitRefusals {
  readonly name?: string;
  readonly address?: string;
  readonly contact?: string;
  readonly code?: string;
  readonly parent?: string;
  readonly panel?: string;
}

interface UnitWrite {
  /** The address the write carried (a new unit's), named in its "in use". */
  readonly address?: string;
  readonly moved: boolean;
  readonly codeChanged: boolean;
}

/**
 * Sorts a refused unit write: an address in use is named at the address
 * field with the address itself; at "where it sits" (a move) with the move's
 * own sentence (E-J3); every other refusal with the shared refusal words.
 */
export function unitRefusals(
  copy: TenantNetworkCopy,
  unitCopy: TenantNetworkUnitCopy,
  answer: Extract<TenantNetworkAnswer<unknown>, { ok: false }>,
  write: UnitWrite,
): UnitRefusals {
  if (answer.problems.length === 0) return { panel: refusalText(copy, answer) };
  const out: { -readonly [K in keyof UnitRefusals]: UnitRefusals[K] } = {};
  for (const problem of answer.problems) {
    const spot = unitProblemSpot(problem, write);
    let text = refusalText(copy, answer, problem);
    if (problem.code === 'address-taken' && spot === 'address') text = unitCopy.addressTaken(write.address ?? '');
    if (problem.code === 'address-taken' && spot === 'parent') text = unitCopy.moveAddressTaken;
    out[spot] ??= text;
  }
  return out;
}

type UnitField = 'name' | 'address' | 'contact' | 'code';

/** The first field a refusal names, in the order the panel draws them. */
function firstRefused(refusals: UnitRefusals): UnitField | undefined {
  return (['name', 'address', 'contact', 'code'] as const).find((field) => refusals[field] !== undefined);
}

/**
 * A unit panel's refusals and its fields' focus: `refuse` draws them and puts
 * focus on the first refused field; `clear` takes one away as it is edited.
 */
export function useUnitRefusals() {
  const [refusals, setRefusals] = useState<UnitRefusals>({});
  const refs: Record<UnitField, React.RefObject<HTMLInputElement | null>> = {
    name: useRef<HTMLInputElement | null>(null),
    address: useRef<HTMLInputElement | null>(null),
    contact: useRef<HTMLInputElement | null>(null),
    code: useRef<HTMLInputElement | null>(null),
  };
  const refuse = (next: UnitRefusals): void => {
    setRefusals(next);
    const field = firstRefused(next);
    if (field) refs[field].current?.focus();
  };
  const clear = (field: keyof UnitRefusals): void => {
    if (refusals[field] !== undefined) setRefusals({ ...refusals, [field]: undefined, panel: undefined });
  };
  return { refusals, refs, refuse, clear };
}

interface AddressFieldProps {
  readonly unitCopy: TenantNetworkUnitCopy;
  readonly value: string;
  /** The address in its final form, the one checked and written (what the answer is about). */
  readonly final: string;
  readonly check: TenantNetworkAddressState;
  readonly error?: string;
  readonly onChange: (typed: string) => void;
  readonly inputRef: React.RefObject<HTMLInputElement | null>;
}

/**
 * The address, after the host's fixed prefix, and under it what the server
 * said of it (E-J2): free, or in use in the danger colour. Empty, or while
 * the question is out, nothing.
 */
export function AddressField({ unitCopy, value, final, check, error, onChange, inputRef }: AddressFieldProps): JSX.Element {
  const current = check.kind !== 'idle' && check.address === final ? check.kind : 'idle';
  const message = error ?? (current === 'taken' ? unitCopy.addressTaken(final) : undefined);
  return (
    <Stack gap={0.5}>
      <Input
        label={unitCopy.address}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        startAdornment={unitCopy.addressPrefix}
        error={message !== undefined}
        helperText={message}
        fullWidth
        autoComplete="off"
        inputProps={{ ref: inputRef }}
        dataTestId="tenant-network-panel-address"
      />
      {message === undefined && current === 'free' ? (
        <Text color="success" size="sm" role="status" dataTestId="tenant-network-address-free">
          {unitCopy.addressFree(final)}
        </Text>
      ) : null}
    </Stack>
  );
}

interface TextFieldProps {
  readonly label: string;
  readonly placeholder: string;
  readonly value: string;
  readonly hint?: string;
  readonly error?: string;
  readonly type?: 'email' | 'text';
  readonly onChange: (value: string) => void;
  readonly inputRef: React.RefObject<HTMLInputElement | null>;
  readonly testId: string;
}

/** An optional text field of a unit: its example, its hint, its refusal in the hint's place. */
export function UnitTextField({ label, placeholder, value, hint, error, type = 'text', onChange, inputRef, testId }: TextFieldProps): JSX.Element {
  return (
    <Input
      label={label}
      placeholder={placeholder}
      value={value}
      type={type}
      onChange={(event) => onChange(event.target.value)}
      error={error !== undefined}
      helperText={error ?? hint}
      fullWidth
      inputProps={{ ref: inputRef }}
      dataTestId={testId}
    />
  );
}
