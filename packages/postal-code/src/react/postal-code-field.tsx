/**
 * The postal-code field: masks the code, asks the host's lookup when it is
 * complete, fills the address by the rule in `./fill`, reports the outcome in
 * a live status line, and moves the cursor to the number.
 *
 * Drawn on `@12-apps/ui`'s outlined `Input` (the label inside the box, or above
 * it with `labelPlacement="above"`), so it matches every other field of the
 * form at the same `size`.
 */

import { FormControl, FormLabel, FormMessage } from '@12-apps/ui/form/Form';
// The outlined entry: the generic `Input` ships MUI's other inputs too.
import { Input } from '@12-apps/ui/form/Input/outlined';
import type React from 'react';
import type { ReactNode } from 'react';
import { useCallback, useRef } from 'react';

import type { ResolvedPostalCodeConfig } from './config';
import { useFill } from './use-fill';
import { useLookup } from './use-lookup';
import type { PostalCodeFieldProps, PostalCodeStatus } from './types';

/** Test ids, all under the form's prefix. */
export function postalCodeTestIds(prefix: string): {
  readonly input: string;
  readonly status: string;
  readonly message: string;
  readonly line: (status: Exclude<PostalCodeStatus, 'idle'>) => string;
  readonly street: string;
  readonly number: string;
} {
  const input = `${prefix}-postal-code`;
  return {
    input,
    status: `${input}-status`,
    message: `${input}-message`,
    line: (status) => `${input}-${status}`,
    street: `${prefix}-street`,
    number: `${prefix}-number`,
  };
}

const INPUT_PROPS = { inputMode: 'numeric' } as const;
const INPUT_PROPS_NO_MANAGERS = {
  ...INPUT_PROPS,
  'data-lpignore': 'true',
  'data-1p-ignore': 'true',
  'data-bwignore': 'true',
} as const;

const byTestId = (doc: Document, id: string): HTMLElement | null =>
  doc.querySelector<HTMLElement>(`[data-testid="${id}"]`);

/**
 * A frame later (so the fill has rendered), moves the cursor to the number.
 * Never away from a field the person moved to while the lookup ran: only from
 * nowhere, from the postal code, or from the street (a tap on a listed address
 * leaves the cursor where the person typed it, FUT-7204).
 */
export function revealNumber(
  anchor: Element | null,
  prefix: string,
  focusNumber: (() => void) | undefined,
  /** Somewhere else the cursor may be moved from: a picked row's list, the search step. */
  also: Element | null | readonly (Element | null)[] = null,
): void {
  const doc = anchor?.ownerDocument;
  if (!doc) return;
  const ids = postalCodeTestIds(prefix);
  const run = (): void => {
    const active = doc.activeElement;
    const leftHere = [byTestId(doc, ids.input), byTestId(doc, ids.street), ...(Array.isArray(also) ? also : [also])];
    if (active !== null && active !== doc.body && !leftHere.some((el) => el?.contains(active))) return;
    if (focusNumber) {
      focusNumber();
      return;
    }
    const number = byTestId(doc, ids.number);
    if (!number) return;
    number.focus({ preventScroll: true });
    // Not every engine has it (jsdom, some older WebViews): the cursor is what matters.
    if (typeof number.scrollIntoView === 'function') number.scrollIntoView({ block: 'center' });
  };
  const frame = doc.defaultView?.requestAnimationFrame;
  if (frame) frame.call(doc.defaultView, run);
  else run();
}

/** A no-break space: one line's height with nothing to read (not copy, so not a word). */
const BLANK_LINE = String.fromCharCode(0xa0);

/** Refuses a `statusReserveLines` the slot cannot hold: it is a count of lines. */
function checkReserveLines(lines: number | undefined): void {
  if (lines === undefined || (Number.isInteger(lines) && lines >= 0)) return;
  throw new Error(`@12-apps/postal-code: statusReserveLines must be a whole number, 0 or more (got ${String(lines)})`);
}

/**
 * `lines` blank lines in one status message: the height of a message that wraps
 * onto that many lines. One line is the bare blank, as the idle room always was.
 */
export function BlankLines({ lines }: { readonly lines: number }): React.ReactElement {
  return (
    <FormMessage>
      {Array.from({ length: lines }, (_, index) => (index === 0 ? BLANK_LINE : [<br key={index} />, BLANK_LINE]))}
    </FormMessage>
  );
}

/** One grid cell for the held room and the shown line: the slot is as tall as the taller of the two. */
const SHARED_CELL: React.CSSProperties = { gridArea: '1 / 1' };

/** The outcome as a live region: announced without taking focus, silent while idle or while the host shows its error. */
function StatusLine({
  status,
  config,
  suppressed,
  anchorRef,
  reserveLines,
}: {
  readonly status: PostalCodeStatus;
  readonly config: ResolvedPostalCodeConfig;
  readonly suppressed: boolean;
  readonly anchorRef: React.RefObject<HTMLElement | null>;
  /** The lines the slot holds (`statusReserveLines`). Unset: one line, while idle only. */
  readonly reserveLines?: number | undefined;
}): React.ReactElement {
  const ids = postalCodeTestIds(config.testIdPrefix);
  const live = (
    <span ref={anchorRef} id={ids.status} data-testid={ids.status} role="status" aria-live="polite" style={reserveLines === undefined ? undefined : SHARED_CELL}>
      {!suppressed && status !== 'idle' && (
        <FormMessage error={status === 'notFound'} dataTestId={ids.line(status)}>
          {config.words[status]}
        </FormMessage>
      )}
    </span>
  );
  if (reserveLines !== undefined) {
    // A set count is held under the shown line too, in the same grid cell: a longer line grows the slot, a shorter one never shrinks it.
    return (
      <span style={{ display: 'grid' }}>
        {!suppressed && reserveLines > 0 && (
          <span aria-hidden="true" data-testid={`${ids.status}-room`} style={{ ...SHARED_CELL, opacity: 0 }}>
            <BlankLines lines={reserveLines} />
          </span>
        )}
        {live}
      </span>
    );
  }
  return (
    <>
      {live}
      {/* The line's room is held while idle, so the fields below do not drop when the lookup starts. */}
      {!suppressed && status === 'idle' && (
        <span aria-hidden="true" data-testid={`${ids.status}-room`}>
          <BlankLines lines={1} />
        </span>
      )}
    </>
  );
}

/** What a wrapping staff field changes in the view (`./staff-field`). */
interface PostalCodeViewExtras {
  readonly config: ResolvedPostalCodeConfig;
  /** The label in place of `words.label` (a required code's). */
  readonly label?: string;
  /** Drawn under the status line, inside the field's control (the required block). */
  readonly below?: ReactNode;
  /**
   * Draws the line under the code in place of the field's own (`./status-slot`),
   * from the lookup's state (`idle` while the host shows its error). It holds
   * `anchorRef`, the place the number is revealed from.
   */
  readonly statusSlot?: (status: PostalCodeStatus, anchorRef: React.RefObject<HTMLElement | null>) => ReactNode;
  /** Moves the cursor to the number, in place of `config.focusNumber`. */
  readonly onFocusNumber?: () => void;
  /** Drawn at the end of the input's box (the search step's trigger). */
  readonly endAdornment?: ReactNode;
}

/**
 * The input's autofill attributes: its name (default `postalCode`), its id (`<prefix>-<name>` when
 * the host names it, else the test id), its `autocomplete` and the password-manager marks.
 */
function inputAttributes(
  testId: string,
  testIdPrefix: string,
  { name, autoComplete, passwordManagers }: Pick<PostalCodeFieldProps, 'name' | 'autoComplete' | 'passwordManagers'>,
): { id: string; name: string; autoComplete: string; inputProps: typeof INPUT_PROPS | typeof INPUT_PROPS_NO_MANAGERS } {
  return {
    id: name === undefined ? testId : `${testIdPrefix}-${name}`,
    name: name ?? 'postalCode',
    autoComplete: autoComplete ?? 'postal-code',
    inputProps: passwordManagers === 'ignore' ? INPUT_PROPS_NO_MANAGERS : INPUT_PROPS,
  };
}

/**
 * The label: the box's own (inside, in a notch), or the form's over the box,
 * pointing at the input, with the box then drawn with none.
 */
function placedLabel(
  text: string,
  placement: PostalCodeFieldProps['labelPlacement'],
  inputId: string,
  error: boolean,
): { readonly above: ReactNode; readonly inside: string | undefined } {
  if (placement !== 'above') return { above: null, inside: text };
  return {
    above: (
      <FormLabel htmlFor={inputId} error={error}>
        {text}
      </FormLabel>
    ),
    inside: undefined,
  };
}

/** The input's change handler: masks the text and tells the fill the user typed. */
function useTyped(
  format: ResolvedPostalCodeConfig['format'],
  fill: ReturnType<typeof useFill>,
  onAddressChange: PostalCodeFieldProps['onAddressChange'],
): (event: React.ChangeEvent<HTMLInputElement>) => void {
  return useCallback(
    (event) => {
      const masked = format.mask(event.target.value);
      fill.typed(masked);
      onAddressChange({ postalCode: masked }, 'typed');
    },
    [fill, format, onAddressChange],
  );
}

/** The lookup behind the field: its state, the typed handler, and the anchor the number is revealed from. */
function useFieldLookup(
  config: ResolvedPostalCodeConfig,
  address: PostalCodeFieldProps['address'],
  onAddressChange: PostalCodeFieldProps['onAddressChange'],
  { disabled, debounceMs, focusNumber }: { readonly disabled: boolean; readonly debounceMs: number; readonly focusNumber: (() => void) | undefined },
): {
  readonly status: PostalCodeStatus;
  readonly handleChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  readonly anchorRef: React.RefObject<HTMLElement | null>;
} {
  const { format, testIdPrefix } = config;
  const anchorRef = useRef<HTMLElement | null>(null);
  const reveal = useCallback(() => revealNumber(anchorRef.current, testIdPrefix, focusNumber), [testIdPrefix, focusNumber]);
  const fill = useFill(address, onAddressChange, reveal);
  const status = useLookup({
    code: format.normalize(address.postalCode),
    complete: format.isValid(address.postalCode),
    disabled,
    debounceMs,
    lookup: config.lookup,
    onFound: fill.apply,
    onEmpty: fill.undo,
    onAsk: fill.asked,
  });
  const handleChange = useTyped(format, fill, onAddressChange);
  return { status, handleChange, anchorRef };
}

/** The field, with a checked configuration. `createWebPostalCode` and the storefront entry bind it. */
export function PostalCodeFieldView({
  config,
  address,
  onAddressChange,
  size,
  disabled = false,
  error,
  tone,
  autoComplete,
  name,
  passwordManagers,
  debounceMs = 500,
  labelPlacement,
  statusReserveLines,
  label,
  below,
  statusSlot,
  onFocusNumber,
  endAdornment,
}: PostalCodeFieldProps & PostalCodeViewExtras): React.ReactElement {
  const { words, testIdPrefix } = config;
  const ids = postalCodeTestIds(testIdPrefix);
  const { status, handleChange, anchorRef } = useFieldLookup(config, address, onAddressChange, {
    disabled,
    debounceMs,
    focusNumber: onFocusNumber ?? config.focusNumber,
  });
  checkReserveLines(statusReserveLines);
  const attributes = inputAttributes(ids.input, testIdPrefix, { name, autoComplete, passwordManagers });
  const placed = placedLabel(label ?? words.label, labelPlacement, attributes.id, Boolean(error));

  return (
    <FormControl fullWidth>
      {placed.above}
      <Input
        {...attributes}
        type="text"
        size={size}
        label={placed.inside}
        placeholder={words.placeholder}
        value={address.postalCode}
        error={Boolean(error)}
        tone={tone}
        disabled={disabled}
        loading={status === 'loading'}
        endAdornment={endAdornment}
        onChange={handleChange}
        data-testid={ids.input}
        aria-describedby={ids.status}
        aria-busy={status === 'loading'}
      />
      {error && (
        <FormMessage error dataTestId={ids.message}>
          {error}
        </FormMessage>
      )}
      {statusSlot === undefined ? (
        <StatusLine
          status={status}
          config={config}
          suppressed={Boolean(error)}
          anchorRef={anchorRef}
          reserveLines={statusReserveLines}
        />
      ) : (
        statusSlot(error ? 'idle' : status, anchorRef)
      )}
      {below}
    </FormControl>
  );
}
