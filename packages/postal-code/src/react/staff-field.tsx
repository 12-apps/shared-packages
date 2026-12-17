/**
 * The field a staff screen draws: the shopper's field (`./postal-code-field`)
 * plus, while the host requires the code, one line under it shared by the
 * lookup and the street search (`./status-slot`), and the required block: the
 * listed codes and "no postal code". With none of the
 * staff props it is exactly the shopper's field.
 */

import { Box } from '@12-apps/ui/layout/Box';
import type React from 'react';
import { useCallback, useMemo, useRef } from 'react';

import type { PostalCodeCandidate } from '../core/types';
import type { ResolvedPostalCodeConfig } from './config';
import { PostalCodeFieldView, revealNumber } from './postal-code-field';
import { RequiredBlock, type PostalCodeMarks } from './required-block';
import { StaffStatusSlot } from './status-slot';
import { noPostalCodeTicked, tickNoPostalCode, type NoPostalCodeChoice } from './required';
import { candidateLine } from './street-candidates';
import type { PostalCodeAddressPatch, PostalCodeFieldProps } from './types';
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

export function StaffPostalCodeField({
  config,
  required = false,
  allowNoPostalCode = false,
  noPostalCode,
  onNoPostalCodeChange,
  marks,
  onFocusNumber,
  bottomInset,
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
