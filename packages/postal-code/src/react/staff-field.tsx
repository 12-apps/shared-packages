/**
 * The field a staff screen draws: the shopper's field (`./postal-code-field`)
 * plus, while the host requires the code, one line under it shared by the
 * lookup and the street search (`./status-slot`), and the required block: the
 * listed codes and "no postal code". With none of the
 * staff props it is exactly the shopper's field.
 */

import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import type React from 'react';
import { useCallback, useEffect, useMemo, useRef } from 'react';

import type { PostalCodeCandidate } from '../core/types';
import { searchStepOf, type ResolvedPostalCodeConfig } from './config';
import { PostalCodeFieldView, postalCodeTestIds, revealNumber } from './postal-code-field';
import { RequiredBlock, type PostalCodeMarks } from './required-block';
import { StaffStatusSlot } from './status-slot';
import { noPostalCodeTicked, tickNoPostalCode, type NoPostalCodeChoice } from './required';
import { SearchStep, searchStepTestIds } from './search-step';
import { candidateLine } from './street-candidates';
import { useRequestSearch } from './use-request-search';
import type { PostalCodeAddressPatch, PostalCodeFieldProps } from './types';
import type { PostalCodeSearchStepWords, PostalCodeStaffWords, ResolvedSearchStepWords } from './config';
import { useStreetSearch } from './use-street-search';

/** The staff props, on top of the shopper field's. */
export interface PostalCodeStaffFieldProps {
  /**
   * The host requires a code now (its own rule, for example a courier that
   * cannot carry a door without one): the field takes `staffWords.requiredLabel`,
   * and the required block (help line, street search, listed codes) shows under it.
   */
  readonly required?: boolean;
  /** Offer "no postal code" under a required code. Needs `noPostalCode` and `onNoPostalCodeChange`. */
  readonly allowNoPostalCode?: boolean;
  /** The box as the form keeps it (`tickNoPostalCode`). */
  readonly noPostalCode?: NoPostalCodeChoice | null;
  /** The box was ticked or unticked: keep the choice. The code's own change goes through `onAddressChange`. */
  readonly onNoPostalCodeChange?: (choice: NoPostalCodeChoice) => void;
  /** Put on each listed code's row and on the box: for a host whose keyboard walks marked controls. */
  readonly marks?: PostalCodeMarks;
  /**
   * Moves the cursor to the number after a listed code is picked or a lookup
   * filled the street, in place of `config.focusNumber`. A host that keeps the
   * cursor where it is on a phone passes its own rule here.
   */
  readonly onFocusNumber?: () => void;
  /** The height the host pins over the bottom of the form's scroller (a sticky bar): the listed codes are revealed clear of it. */
  readonly bottomInset?: () => number;
  /**
   * With `streetSearch: 'onRequest'`: the step is a bottom sheet on a phone and
   * an inline panel otherwise. The host says which (its own phone rule); the
   * package never reads the window. Default `false`.
   */
  readonly isPhone?: boolean;
}

/** The web field's props: the shopper field's and the staff ones. */
export type WebPostalCodeFieldProps = PostalCodeFieldProps & PostalCodeStaffFieldProps;

const fail = (what: string): never => {
  throw new Error(`@12-apps/postal-code: ${what}`);
};

/** Refuses a staff prop set the field cannot draw. */
function checkStaffProps(
  config: ResolvedPostalCodeConfig,
  { required, allowNoPostalCode, onNoPostalCodeChange }: PostalCodeStaffFieldProps,
): void {
  if (required === true && config.staffWords === undefined) fail('config.staffWords is required for a required field');
  if (allowNoPostalCode === true && typeof onNoPostalCodeChange !== 'function') {
    fail('onNoPostalCodeChange is required with allowNoPostalCode');
  }
}

/** The required block's state and handlers: the street search, the pick, and the "no postal code" box. */
function useRequiredBlock(
  config: ResolvedPostalCodeConfig,
  field: Pick<PostalCodeFieldProps, 'address' | 'onAddressChange'> & { readonly disabled: boolean },
  staff: PostalCodeStaffFieldProps & { readonly required: boolean; readonly allowNoPostalCode: boolean },
) {
  const { address, onAddressChange, disabled } = field;
  const { required, allowNoPostalCode, noPostalCode, onNoPostalCodeChange, onFocusNumber } = staff;
  const { testIdPrefix, country } = config;
  const ticked = required && allowNoPostalCode && noPostalCodeTicked(address, noPostalCode);
  const blockRef = useRef<HTMLDivElement | null>(null);

  const change = useCallback((patch: PostalCodeAddressPatch) => onAddressChange(patch, 'street-search'), [onAddressChange]);
  const { state, pick } = useStreetSearch({ address, active: required && !ticked && !disabled, config, change });

  const focusRef = useRef(onFocusNumber ?? config.focusNumber);
  focusRef.current = onFocusNumber ?? config.focusNumber;
  const picked = useCallback(
    (candidate: PostalCodeCandidate) => {
      pick(candidate);
      // The row leaves with the list: the cursor goes on to the number, never left nowhere.
      revealNumber(blockRef.current, testIdPrefix, focusRef.current, blockRef.current);
    },
    [pick, testIdPrefix],
  );

  const onTick = useCallback(
    (on: boolean) => {
      const next = tickNoPostalCode(address, on, noPostalCode);
      onNoPostalCodeChange?.(next.choice);
      onAddressChange(next.patch, 'no-postal-code');
    },
    [address, noPostalCode, onAddressChange, onNoPostalCodeChange],
  );

  const lineOf = useMemo(() => (candidate: PostalCodeCandidate) => candidateLine(candidate, country), [country]);
  return { ticked, blockRef, state, picked, onTick, lineOf };
}

/** The on-request step: its state, the pick's cursor move, and the "no postal code" choice it shares with the box. */
function useOnRequest(
  config: ResolvedPostalCodeConfig,
  field: Pick<PostalCodeFieldProps, 'address' | 'onAddressChange'>,
  staff: PostalCodeStaffFieldProps & { readonly allowNoPostalCode: boolean },
) {
  const { address, onAddressChange } = field;
  const { allowNoPostalCode, noPostalCode, onNoPostalCodeChange, onFocusNumber } = staff;
  const { testIdPrefix } = config;
  const contentRef = useRef<HTMLDivElement | null>(null);
  const anchorRef = useRef<HTMLElement | null>(null);
  const focusRef = useRef(onFocusNumber ?? config.focusNumber);
  focusRef.current = onFocusNumber ?? config.focusNumber;
  const ticked = allowNoPostalCode && noPostalCodeTicked(address, noPostalCode);
  const undone = useRef(false);

  const onTaken = useCallback(() => {
    revealNumber(anchorRef.current, testIdPrefix, focusRef.current, [contentRef.current, anchorRef.current?.parentElement ?? null]);
  }, [testIdPrefix]);
  const change = useCallback((patch: PostalCodeAddressPatch) => onAddressChange(patch, 'street-search'), [onAddressChange]);
  const search = useRequestSearch({ address, config, change, onTaken });

  const tick = useCallback(
    (on: boolean) => {
      const next = tickNoPostalCode(address, on, on ? noPostalCode : null);
      onNoPostalCodeChange?.(next.choice);
      onAddressChange(next.patch, 'no-postal-code');
    },
    [address, noPostalCode, onAddressChange, onNoPostalCodeChange],
  );
  // The panel (and its focused button) leaves with the step: the cursor goes back to the trigger, never to the page.
  const back = useRef(false);
  const { close, open } = search;
  const closeStep = useCallback(() => {
    back.current = true;
    close();
  }, [close]);
  const noCode = useCallback(() => {
    closeStep();
    tick(true);
  }, [closeStep, tick]);
  const typeCode = useCallback(() => {
    undone.current = true;
    tick(false);
  }, [tick]);
  // The code field is editable again a render after the undo: the cursor goes to it then.
  useEffect(() => {
    if (ticked || !undone.current) return;
    undone.current = false;
    const doc = anchorRef.current?.ownerDocument;
    doc?.querySelector<HTMLElement>(`[data-testid="${postalCodeTestIds(testIdPrefix).input}"]`)?.focus();
  }, [ticked, testIdPrefix]);
  useEffect(() => {
    if (open) {
      back.current = false;
      return;
    }
    if (!back.current) return;
    back.current = false;
    const doc = anchorRef.current?.ownerDocument;
    doc?.querySelector<HTMLElement>(`[data-testid="${searchStepTestIds(testIdPrefix).trigger}"]`)?.focus();
  }, [open, ticked, testIdPrefix]);
  return { search, ticked, contentRef, anchorRef, noCode, typeCode, closeStep };
}

export function StaffPostalCodeField({
  config,
  required = false,
  allowNoPostalCode = false,
  noPostalCode,
  onNoPostalCodeChange,
  marks,
  onFocusNumber,
  bottomInset,
  isPhone = false,
  ...field
}: WebPostalCodeFieldProps & { readonly config: ResolvedPostalCodeConfig }): React.ReactElement {
  const { disabled = false, error } = field;
  const { staffWords, testIdPrefix } = config;
  checkStaffProps(config, { required, allowNoPostalCode, onNoPostalCodeChange });
  const { ticked, blockRef, state, picked, onTick, lineOf } = useRequiredBlock(
    config,
    { address: field.address, onAddressChange: field.onAddressChange, disabled },
    { required, allowNoPostalCode, noPostalCode, onNoPostalCodeChange, onFocusNumber },
  );

  const stepWords = searchStepOf(config);
  const request = useOnRequest(config, field, { allowNoPostalCode, noPostalCode, onNoPostalCodeChange, onFocusNumber });
  if (stepWords !== null) {
    return (
      <OnRequestField
        {...field}
        config={config}
        words={stepWords}
        request={request}
        staff={{ required, allowNoPostalCode, marks, isPhone, bottomInset, onFocusNumber }}
      />
    );
  }
  if (!required || staffWords === undefined) {
    return <PostalCodeFieldView {...field} config={config} onFocusNumber={onFocusNumber} />;
  }
  return (
    <PostalCodeFieldView
      {...field}
      config={config}
      label={staffWords.requiredLabel}
      disabled={disabled || ticked}
      error={ticked ? undefined : error}
      onFocusNumber={onFocusNumber}
      statusSlot={(status, anchorRef) => (
        <StaffStatusSlot
          config={config}
          words={staffWords}
          status={status}
          anchorRef={anchorRef}
          state={state}
          postalCode={field.address.postalCode}
          ticked={ticked}
          marked={Boolean(error)}
          reserveLines={field.statusReserveLines}
        />
      )}
      below={
        <Box ref={blockRef}>
          <RequiredBlock
            prefix={testIdPrefix}
            words={staffWords}
            state={state}
            lineOf={lineOf}
            onPick={picked}
            allowNoPostalCode={allowNoPostalCode}
            ticked={ticked}
            onTick={onTick}
            marks={marks}
            bottomInset={bottomInset}
          />
        </Box>
      }
    />
  );
}

interface OnRequestStaff {
  readonly required: boolean;
  readonly allowNoPostalCode: boolean;
  readonly marks: PostalCodeMarks | undefined;
  readonly isPhone: boolean;
  readonly bottomInset: (() => number) | undefined;
  readonly onFocusNumber: (() => void) | undefined;
}

/** The button under the field: opens the step, or, with "no postal code" on, gives the code back. */
function StepTrigger({
  config,
  words,
  request,
  disabled,
}: {
  readonly config: ResolvedPostalCodeConfig;
  readonly words: PostalCodeSearchStepWords;
  readonly request: ReturnType<typeof useOnRequest>;
  readonly disabled: boolean;
}): React.ReactElement {
  const { ticked, typeCode, search } = request;
  // The button sits on its own line under the field, at its word's full width: inside the field's end it had to fit beside the label, which cut the host's words at 320 px.
  return (
    <Box alignSelf="start">
      <Button
        type="button"
        variant="text"
        size="sm"
        disabled={disabled}
        onClick={ticked ? typeCode : search.openStep}
        dataTestId={searchStepTestIds(config.testIdPrefix).trigger}
      >
        {ticked ? words.typePostalCode : words.dontKnowPostalCode}
      </Button>
    </Box>
  );
}

/** The field with the on-request step: a button under the field that opens it, and the lines it leaves under the code. */
function OnRequestField({
  config,
  words,
  request,
  staff,
  ...field
}: PostalCodeFieldProps & {
  readonly config: ResolvedPostalCodeConfig;
  readonly words: PostalCodeStaffWords & ResolvedSearchStepWords;
  readonly request: ReturnType<typeof useOnRequest>;
  readonly staff: OnRequestStaff;
}): React.ReactElement {
  const { search, ticked, contentRef, anchorRef, noCode, closeStep } = request;
  const { required, allowNoPostalCode, marks, isPhone, bottomInset, onFocusNumber } = staff;
  const { disabled = false, error } = field;
  const { testIdPrefix, country } = config;
  const lineOf = useMemo(() => (candidate: PostalCodeCandidate) => candidateLine(candidate, country), [country]);
  return (
    <PostalCodeFieldView
      {...field}
      config={config}
      label={required ? words.requiredLabel : undefined}
      disabled={disabled || ticked}
      error={ticked ? undefined : error}
      onFocusNumber={onFocusNumber}
      statusSlot={(status, anchorHold) => {
        anchorRef.current = anchorHold.current;
        return (
          <StaffStatusSlot
            config={config}
            words={words}
            status={status}
            anchorRef={anchorHold}
            state={{ kind: 'idle' }}
            postalCode={field.address.postalCode}
            ticked={ticked}
            marked={Boolean(error)}
            step={words}
            filled={search.filled !== null && search.filled === field.address.postalCode}
            required={required}
            reserveLines={field.statusReserveLines}
          />
        );
      }}
      below={
        <>
        <StepTrigger config={config} words={words} request={request} disabled={disabled} />
        <SearchStep
          prefix={testIdPrefix}
          words={words}
          isPhone={isPhone}
          open={search.open && !ticked}
          street={search.street}
          town={search.town}
          stateCode={search.stateCode}
          stateNeeded={search.stateNeeded}
          state={search.state}
          canSearch={search.canSearch}
          onStreet={search.setStreet}
          onTown={search.setTown}
          onStateCode={search.setStateCode}
          onSearch={search.search}
          onClose={closeStep}
          lineOfCandidate={lineOf}
          onPick={search.pick}
          allowNoPostalCode={allowNoPostalCode}
          onNoPostalCode={noCode}
          marks={marks}
          bottomInset={bottomInset}
          contentRef={contentRef}
        />
        </>
      }
    />
  );
}
