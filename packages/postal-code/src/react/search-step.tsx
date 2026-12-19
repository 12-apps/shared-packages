/**
 * The on-request street search step (`streetSearch: 'onRequest'`): the title,
 * Rua, Cidade and UF on one row, Buscar, what the search found, and "no postal code".
 *
 * The host says which shape through `isPhone`: a bottom `Sheet` on a phone, an
 * inline panel under the code on a computer. The package never reads the
 * window. Every word is the host's. Made of `@12-apps/ui` `data-display/Sheet`,
 * `form/Button`, `form/Form`, `form/Input`, `layout/Box`, `layout/Stack` and
 * `typography/Text` alone. Staff only: nothing here is on the storefront
 * entry's graph.
 */

import { Alert } from '@12-apps/ui/data-display/Alert';
import { Sheet } from '@12-apps/ui/data-display/Sheet';
import { Button } from '@12-apps/ui/form/Button';
import { FormControl, FormMessage } from '@12-apps/ui/form/Form';
import { Input } from '@12-apps/ui/form/Input/outlined';
import { Box } from '@12-apps/ui/layout/Box';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';
import type React from 'react';
import { useEffect, useRef } from 'react';

import type { PostalCodeCandidate } from '../core/types';
import type { PostalCodeStaffWords, ResolvedSearchStepWords } from './config';
import { Candidates, type PostalCodeMarks } from './required-block';
import type { RequestSearchState } from './use-request-search';

/** The step's test ids, all under the form's prefix. */
export function searchStepTestIds(prefix: string): {
  readonly step: string;
  readonly street: string;
  readonly town: string;
  readonly stateCode: string;
  readonly stateNeeded: string;
  readonly search: string;
  readonly line: string;
  readonly noPostalCode: string;
  readonly trigger: string;
} {
  return {
    step: `${prefix}-cep-search`,
    street: `${prefix}-cep-search-street`,
    town: `${prefix}-cep-search-town`,
    stateCode: `${prefix}-cep-search-state`,
    stateNeeded: `${prefix}-cep-search-state-needed`,
    search: `${prefix}-cep-search-go`,
    line: `${prefix}-cep-search-line`,
    noPostalCode: `${prefix}-cep-search-none`,
    trigger: `${prefix}-cep-search-open`,
  };
}

const NO_MARKS: PostalCodeMarks = {};
const NO_INSET = (): number => 0;

/** The one line under the buttons: what the search is doing or found. */
function lineOf(state: RequestSearchState, words: PostalCodeStaffWords & ResolvedSearchStepWords): string | null {
  if (state.kind === 'searching') return words.searching;
  if (state.kind === 'none') return words.none;
  if (state.kind === 'failed') return words.searchFailed;
  if (state.kind === 'limited') return words.limited;
  return null;
}

interface SearchStepProps {
  readonly prefix: string;
  readonly words: PostalCodeStaffWords & ResolvedSearchStepWords;
  /** The host says which shape: a bottom sheet on a phone, an inline panel otherwise. */
  readonly isPhone: boolean;
  readonly open: boolean;
  readonly street: string;
  readonly town: string;
  /** The step's state (UF). */
  readonly stateCode: string;
  /** Show the hint that the town was left out for want of a state. */
  readonly stateNeeded: boolean;
  readonly state: RequestSearchState;
  readonly canSearch: boolean;
  readonly onStreet: (value: string) => void;
  readonly onTown: (value: string) => void;
  readonly onStateCode: (value: string) => void;
  readonly onSearch: () => void;
  readonly onClose: () => void;
  readonly lineOfCandidate: (candidate: PostalCodeCandidate) => string;
  readonly onPick: (candidate: PostalCodeCandidate) => void;
  /** "No postal code" is drawn only when the host allows going without a code. */
  readonly allowNoPostalCode: boolean;
  readonly onNoPostalCode: () => void;
  readonly marks?: PostalCodeMarks;
  readonly bottomInset?: () => number;
  /** Held by the step's content, so a pick may move the cursor from inside it. */
  readonly contentRef: React.RefObject<HTMLDivElement | null>;
}

function StepHeader({
  title,
  close,
  onClose,
}: {
  readonly title: string;
  readonly close: string;
  readonly onClose: () => void;
}): React.ReactElement {
  return (
    <Box direction="row" justify="between" align="center" gap={1}>
      <Text as="strong" weight="semibold">
        {title}
      </Text>
      <Button type="button" variant="text" size="sm" onClick={onClose} aria-label={close}>
        {close}
      </Button>
    </Box>
  );
}

function StepInput({
  id,
  label,
  value,
  onChange,
  onKeyDown,
  maxLength,
  describedBy,
}: {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => void;
  readonly maxLength?: number;
  readonly describedBy?: string;
}): React.ReactElement {
  return (
    <FormControl fullWidth>
      <Input
        id={id}
        label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={onKeyDown}
        autoComplete="off"
        data-testid={id}
        {...(maxLength === undefined ? {} : { inputProps: { maxLength } })}
        {...(describedBy === undefined ? {} : { 'aria-describedby': describedBy })}
      />
    </FormControl>
  );
}

/** A state is two letters: its box is narrow, so Cidade keeps the row on a 320 px phone. */
const STATE_COLUMN_PX = 88;

/** Cidade and UF on one row; under them, while a town was left out for want of a state, the line that says so, read with the UF. */
function TownAndState({
  ids,
  words,
  town,
  stateCode,
  stateNeeded,
  onTown,
  onStateCode,
  enter,
}: {
  readonly ids: ReturnType<typeof searchStepTestIds>;
  readonly words: ResolvedSearchStepWords;
  readonly town: string;
  readonly stateCode: string;
  readonly stateNeeded: boolean;
  readonly onTown: (value: string) => void;
  readonly onStateCode: (value: string) => void;
  readonly enter: (event: React.KeyboardEvent<HTMLElement>) => void;
}): React.ReactElement {
  return (
    <Stack gap={0.5}>
      <Box columns={[{ min: 0, max: '1fr' }, STATE_COLUMN_PX]} gap={1}>
        <StepInput id={ids.town} label={words.town} value={town} onChange={onTown} onKeyDown={enter} />
        <StepInput
          id={ids.stateCode}
          label={words.state}
          value={stateCode}
          onChange={onStateCode}
          onKeyDown={enter}
          maxLength={2}
          {...(stateNeeded ? { describedBy: ids.stateNeeded } : {})}
        />
      </Box>
      {stateNeeded && (
        <FormMessage id={ids.stateNeeded} dataTestId={ids.stateNeeded}>
          {words.stateNeeded}
        </FormMessage>
      )}
    </Stack>
  );
}

/** Buscar disables itself while it asks: the cursor stays in the step, on Rua, never dropped to the page. */
function useKeepCursor(contentRef: React.RefObject<HTMLDivElement | null>, streetId: string, searching: boolean): void {
  useEffect(() => {
    if (!searching) return;
    const root = contentRef.current;
    const active = root?.ownerDocument.activeElement;
    if (root === null || !active || (active !== root.ownerDocument.body && !root.contains(active))) return;
    if (active.tagName === 'INPUT') return;
    root.querySelector<HTMLInputElement>(`[data-testid="${streetId}"]`)?.focus();
  }, [contentRef, streetId, searching]);
}

/** The step's status line: a failure is an Alert (its ink holds 4.5:1 on a dark sheet, which the plain error colour does not) that announces itself; every other line sits in one polite region, so each state has exactly one live region. */
function StepLine({ line, failed, testId }: { readonly line: string | null; readonly failed: boolean; readonly testId: string }): React.ReactElement {
  if (failed && line !== null) {
    return (
      <Alert variant="danger" announce="polite" data-testid={testId}>
        {line}
      </Alert>
    );
  }
  return (
    <Box role="status" aria-live="polite">
      {line !== null && <FormMessage dataTestId={testId}>{line}</FormMessage>}
    </Box>
  );
}

function StepContent({
  prefix,
  words,
  street,
  town,
  stateCode,
  stateNeeded,
  state,
  canSearch,
  onStreet,
  onTown,
  onStateCode,
  onSearch,
  onClose,
  lineOfCandidate,
  onPick,
  allowNoPostalCode,
  onNoPostalCode,
  marks = NO_MARKS,
  bottomInset = NO_INSET,
  contentRef,
  header,
}: Omit<SearchStepProps, 'isPhone' | 'open'> & { readonly header: boolean }): React.ReactElement {
  const ids = searchStepTestIds(prefix);
  const line = lineOf(state, words);
  useEffect(() => {
    // Rua first: the step opens to be typed in.
    contentRef.current?.querySelector<HTMLInputElement>(`[data-testid="${ids.street}"]`)?.focus();
  }, [contentRef, ids.street]);
  useKeepCursor(contentRef, ids.street, state.kind === 'searching');
  const enter = (event: React.KeyboardEvent<HTMLElement>): void => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    if (canSearch) onSearch();
  };
  // The phone's Sheet closes itself on Escape; the inline panel has no dialog around it.
  const escape = (event: React.KeyboardEvent<HTMLElement>): void => {
    if (event.key !== 'Escape') return;
    // The panel is not the host's dialog: the key ends the panel only, so a Dialog around the form keeps what was typed.
    event.stopPropagation();
    event.preventDefault();
    onClose();
  };
  return (
    <Box ref={contentRef} dataTestId={ids.step} onKeyDown={header ? escape : undefined}>
      <Stack gap={1.5}>
        {header && <StepHeader title={words.searchTitle} close={words.close} onClose={onClose} />}
        <StepInput id={ids.street} label={words.street} value={street} onChange={onStreet} onKeyDown={enter} />
        <TownAndState ids={ids} words={words} enter={enter} {...{ town, stateCode, stateNeeded, onTown, onStateCode }} />
        <Button type="button" variant="solid" onClick={onSearch} disabled={!canSearch} dataTestId={ids.search}>
          {words.search}
        </Button>
        <StepLine line={line} failed={state.kind === 'failed'} testId={ids.line} />
        {state.kind === 'many' && (
          <Candidates
            candidates={state.candidates}
            lineOf={lineOfCandidate}
            prefix={prefix}
            question={words.pick}
            marks={marks}
            bottomInset={bottomInset}
            onPick={onPick}
          />
        )}
        {allowNoPostalCode && (
          <Button type="button" variant="text" onClick={onNoPostalCode} dataTestId={ids.noPostalCode} {...marks}>
            {words.noPostalCode}
          </Button>
        )}
      </Stack>
    </Box>
  );
}

export function SearchStep(props: SearchStepProps): React.ReactElement | null {
  const { open, isPhone, words, onClose, prefix } = props;
  const wasOpen = useRef(false);
  wasOpen.current = open;
  if (!open) return null;
  if (isPhone) {
    return (
      <Sheet
        open
        position="bottom"
        title={words.searchTitle}
        closeLabel={words.close}
        asDialog
        onOpenChange={(next) => {
          if (!next) onClose();
        }}
        dataTestId={`${prefix}-cep-search-sheet`}
      >
        <StepContent {...props} header={false} />
      </Sheet>
    );
  }
  return <StepContent {...props} header />;
}
