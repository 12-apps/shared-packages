/**
 * The field's props and the words it reports with.
 */

import type { AddressField } from '../core/types';

/** The address the field reads: the code, the four fields a lookup fills, and the number. */
export interface PostalCodeAddress extends Readonly<Record<AddressField, string>> {
  /** The postal code as typed, masked. */
  readonly postalCode: string;
  /** The number: never written by a lookup, read to decide whether the cursor moves to it. */
  readonly number: string;
}

/** What the field changes. */
export type PostalCodeAddressPatch = Partial<Pick<PostalCodeAddress, 'postalCode' | AddressField>>;

/**
 * Where a change came from:
 * - `typed` — a keystroke in the postal-code field (the patch holds `postalCode`);
 * - `typed-lookup` — an answer for a code the person typed;
 * - `lookup` — any other answer: the one run on mount for a saved address, or an undo;
 * - `street-search` — a code the street search took or the person picked from its list (staff);
 * - `no-postal-code` — "no postal code" ticked (the code emptied) or unticked (the code given back) (staff);
 * - `cleared` — the code erased by the doubt's own answer (staff).
 */
export type PostalCodeEditSource =
  | 'typed'
  | 'typed-lookup'
  | 'lookup'
  | 'street-search'
  | 'no-postal-code'
  | 'cleared';

/** The lookup's state, as the status line shows it. `idle` shows nothing. */
export type PostalCodeStatus = 'idle' | 'loading' | 'found' | 'notFound' | 'failed';

/** The field's props (the configuration is bound by `createWebPostalCode`). */
export interface PostalCodeFieldProps {
  /** The form's address. Extra keys are ignored. */
  readonly address: PostalCodeAddress;
  /** Applies a change to the form's address. */
  readonly onAddressChange: (patch: PostalCodeAddressPatch, source: PostalCodeEditSource) => void;
  /** The input's size, on `Input`'s scale. Default `md`. */
  readonly size?: 'sm' | 'md' | 'lg';
  /** Disables the input; no lookup runs while disabled. */
  readonly disabled?: boolean;
  /** The host's own message for this field (a validation). The status line is silent while it shows. */
  readonly error?: string;
  /**
   * `warning` draws the code in the warning colour: the host passes it while the
   * CEP doubt is shown or held (`doubt.named !== null`). `error` wins when both are set.
   */
  readonly tone?: 'warning';
  /** The input's `autocomplete`. Default `postal-code`; `off` when the form holds somebody else's address. */
  readonly autoComplete?: string;
  /**
   * The input's `name`. Default `postalCode`. A form that holds somebody else's address passes an
   * opaque name with no address word in it (`third-party-a`), with `autoComplete="off"` and
   * `passwordManagers="ignore"`: Chrome ignores `autocomplete="off"` and reads the name, the id and
   * the label, so this removes the name and id signals and reduces autofill; the label can still
   * classify the field. The input's id follows the name (`<prefix>-<name>`); its test id stays
   * `<prefix>-postal-code`.
   */
  readonly name?: string;
  /** `ignore` marks the input for password managers to leave alone. Default `offer`. */
  readonly passwordManagers?: 'offer' | 'ignore';
  /** Milliseconds after the last keystroke before the lookup runs. Default 500. */
  readonly debounceMs?: number;
  /**
   * Where the label is drawn. `inside` (the default) is the outlined box's own label, in a notch of
   * its border. `above` draws it over the box as the form's label (`FormLabel`, pointing at the
   * input's id), like a form whose other fields carry their label above: the box then has no label
   * and no notch, and the host's `error` colours the label.
   */
  readonly labelPlacement?: 'inside' | 'above';
  /**
   * How many lines the status slot keeps, so the fields below do not move when a line shows.
   * Default: the shopper field keeps one line while idle, and a staff field keeps the height of its
   * tallest line. With a number, the slot keeps that many lines whether a line shows or not (`1`:
   * one line); a longer line, a wrapped `notFound` or `failed` say, grows it, and a shorter one
   * never shrinks it. A staff field that asks for its code also keeps its help line's height, in
   * every state (ticked "no postal code" and the host's error too). `0`: no blank line, so the
   * shopper field holds nothing while idle and such a staff field only its help line. A whole
   * number, 0 or more.
   */
  readonly statusReserveLines?: number;
}
