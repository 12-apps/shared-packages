/**
 * The field's side of the address form: what an answer may write, when the
 * cursor moves to the number, and which postal code the person typed.
 */

import { useRef } from 'react';

import type { AddressField, PostalAddress } from '../core/types';
import { FILLED_FIELDS, postalCodeFill, postalCodeUndo, type PostalCodeFilled } from './fill';
import type { PostalCodeAddress, PostalCodeAddressPatch, PostalCodeEditSource } from './types';

/** What the field hands the lookup and the input. */
interface FillHandlers {
  /** A found answer fills what it is allowed to (`./fill`). */
  readonly apply: (answer: PostalAddress) => void;
  /** A miss or a failure takes back the previous answer. */
  readonly undo: () => void;
  /** Called on every keystroke with the masked code. */
  readonly typed: (masked: string) => void;
  /** Called when the code is asked about: the form as it stands then is what an edit is measured from. */
  readonly asked: () => void;
}

/** Every field the person can type in besides the code: an edit to any of them means they moved on. */
const TYPED_FIELDS: readonly (keyof PostalCodeAddress)[] = [...FILLED_FIELDS, 'number'];

/** The fields the person edited between `before` (the ask) and `now`. */
function editedSince(before: PostalCodeAddress | null, now: PostalCodeAddress): readonly (keyof PostalCodeAddress)[] {
  if (before === null) return [];
  return TYPED_FIELDS.filter((field) => before[field] !== now[field]);
}

/**
 * @param reveal - moves the cursor to the number (a frame later); called when an
 *   answer wrote the street while the number is empty.
 */
export function useFill(
  address: PostalCodeAddress,
  change: (patch: PostalCodeAddressPatch, source: PostalCodeEditSource) => void,
  reveal: () => void,
): FillHandlers {
  /** What the last answer wrote, so the next may replace it and a miss may undo it. */
  const filledRef = useRef<PostalCodeFilled>({});
  /**
   * The address as of NOW: the lookup is debounced, so an answer lands against
   * a form the person may have changed since the render that asked.
   */
  const addressRef = useRef(address);
  addressRef.current = address;
  /**
   * The code exactly as the last keystroke left it. An answer replaces a typed
   * street only while the form still holds THAT code: the lookup run on mount
   * for a saved address, and one a host triggers by swapping the whole address
   * in, never touch what was typed.
   */
  const typedRef = useRef<string | null>(null);
  // The code moved away from the last keystroke's (cleared, replaced by a host):
  // a code that comes back later is the form's, not a keystroke's. Cleared in
  // render, so this reads `change` as a plain state setter: a host whose state
  // lands later would lose the keystroke here.
  if (typedRef.current !== null && address.postalCode !== typedRef.current) typedRef.current = null;

  /**
   * The form as it stood when the code was asked about (FUT-3813). A field the
   * person edited since was typed while the answer was on its way: it is never
   * overwritten, and the cursor is never pulled out from under their typing.
   */
  const askedRef = useRef<PostalCodeAddress | null>(null);

  const changeRef = useRef(change);
  changeRef.current = change;
  const revealRef = useRef(reveal);
  revealRef.current = reveal;

  const handlersRef = useRef<FillHandlers | null>(null);
  handlersRef.current ??= {
    apply(answer) {
      const now = addressRef.current;
      const edited = editedSince(askedRef.current, now);
      askedRef.current = null;
      const replaceTyped = now.postalCode === typedRef.current;
      const keep = FILLED_FIELDS.filter((field: AddressField) => edited.includes(field));
      const write = postalCodeFill(now, filledRef.current, answer, { replaceTyped, keep });
      filledRef.current = write.filled;
      if (Object.keys(write.patch).length > 0) changeRef.current(write.patch, replaceTyped ? 'typed-lookup' : 'lookup');
      // The street is answered, so the number is the next thing only the person
      // knows, and it sits mid-form, below the fold on a phone. Never after an
      // edit since the ask: the person's next keystroke belongs where they are.
      if (write.patch.street && now.number.trim() === '' && edited.length === 0) revealRef.current();
    },
    undo() {
      askedRef.current = null;
      const write = postalCodeUndo(addressRef.current, filledRef.current);
      filledRef.current = write.filled;
      if (Object.keys(write.patch).length > 0) changeRef.current(write.patch, 'lookup');
    },
    typed(masked) {
      typedRef.current = masked;
    },
    asked() {
      askedRef.current = addressRef.current;
    },
  };
  return handlersRef.current;
}
