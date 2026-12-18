/**
 * The CEP doubt, drawn under the address: a postal code that names another
 * street than the typed one (`usePostalCodeDoubt`).
 *
 * - `live`: an amber warning naming the code's own street and town, with two
 *   answers: look for the typed street's codes, or erase the code. The search
 *   lists its codes with the required block's rows, or says why there is
 *   none: nothing found, the host's budget refused it (`limited`, not an
 *   error), or it failed (`searchFailed`, reported once, the doubt stays).
 * - `onSave`: only the held save's warning, under the code. No buttons.
 *
 * Without `doubt` it draws nothing and asks nothing. Made of `@12-apps/ui`
 * `form/Button`, `Alert`, `Box`, `Stack` and `Text` alone. Staff only.
 */

import { Alert } from '@12-apps/ui/data-display/Alert';
import { Button } from '@12-apps/ui/form/Button';
import { Label } from '@12-apps/ui/form/Label';
import { Box } from '@12-apps/ui/layout/Box';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';
import type React from 'react';
import { useEffect, useRef, useState } from 'react';

import type { PostalCodeCandidate } from '../core/types';
import type { ResolvedPostalCodeConfig } from './config';
import type { PostalCodeDoubt, PostalCodeNamed } from './use-postal-code-doubt';
import { CandidateRow, revealList, type PostalCodeMarks } from './required-block';
import { candidateLine, candidatePatch, foundOf, splitByStreet, type StreetSearchFound } from './street-candidates';
import type { PostalCodeAddress, PostalCodeEditSource, PostalCodeAddressPatch } from './types';
import { reportFailure, statusOf, streetQueryOf } from './use-street-search';

/** The doubt's test ids, all under the form's prefix. */
export function postalCodeCheckTestIds(prefix: string): {
  readonly doubt: string;
  readonly saveDoubt: string;
  readonly find: string;
  readonly clear: string;
  readonly found: (kind: 'searching' | 'none' | 'limited' | 'failed') => string;
  readonly candidates: string;
  readonly otherStreets: string;
  readonly pick: (postalCode: string) => string;
} {
  return {
    doubt: `${prefix}-cep-doubt`,
    saveDoubt: `${prefix}-cep-save-doubt`,
    find: `${prefix}-cep-find`,
    clear: `${prefix}-cep-clear`,
    found: (kind) => `${prefix}-cep-found-${kind}`,
    candidates: `${prefix}-cep-candidates`,
    otherStreets: `${prefix}-cep-other-streets`,
    pick: (postalCode) => `${prefix}-cep-pick-${postalCode}`,
  };
}

/** What the search left, for the question it was asked. */
type Found = { readonly kind: 'idle' } | { readonly kind: 'searching' } | StreetSearchFound;

const NO_MARKS: PostalCodeMarks = {};
const NO_INSET = (): number => 0;

export interface PostalCodeCheckProps {
  /** The form's address. */
  readonly address: PostalCodeAddress;
  readonly onAddressChange: (patch: PostalCodeAddressPatch, source: PostalCodeEditSource) => void;
  /** The host's `usePostalCodeDoubt`. Without it nothing is drawn and nothing is asked. */
  readonly doubt?: PostalCodeDoubt;
  /** The height the host pins over the bottom of the form's scroller: the warning is revealed clear of it. */
  readonly bottomInset?: () => number;
}

/** What identifies the question a search answered: the typed street and town, and the code in doubt. */
function questionOf(address: PostalCodeAddress): string {
  return [address.postalCode, address.street, address.city, address.state].join('|');
}

/** The search, once per press: its answer, reported when it failed. */
async function askSearch(config: ResolvedPostalCodeConfig, address: PostalCodeAddress): Promise<unknown> {
  const { searchByStreet } = config;
  if (searchByStreet === undefined) return null;
  try {
    return await searchByStreet(streetQueryOf(address));
  } catch (error: unknown) {
    const status = statusOf(error);
    reportFailure(config.report, { reason: 'threw', ...(status === undefined ? {} : { status }) });
    return { threw: true };
  }
}

export function PostalCodeCheckView({
  config,
  address,
  onAddressChange,
  doubt,
  bottomInset = NO_INSET,
}: PostalCodeCheckProps & { readonly config: ResolvedPostalCodeConfig }): React.ReactElement | null {
  const { checkWords, testIdPrefix } = config;
  const ids = postalCodeCheckTestIds(testIdPrefix);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const insetRef = useRef(bottomInset);
  insetRef.current = bottomInset;
  const named = doubt?.named ?? null;
  // The alert opens under the field being typed, at the bottom of a phone: brought up.
  useEffect(() => {
    if (named !== null) revealList(boxRef.current, insetRef.current);
  }, [named]);
  if (doubt === undefined || named === null) return null;
  assertDoubtConfig(config);

  if (doubt.mode === 'onSave') {
    return (
      <Box ref={boxRef}>
        <Alert variant="warning" announce="polite" data-testid={ids.saveDoubt}>
          {checkWords?.saveDoubt(named.postalCode, named.street)}
        </Alert>
      </Box>
    );
  }
  return (
    <LiveDoubt
      config={config}
      address={address}
      onAddressChange={onAddressChange}
      named={named}
      bottomInset={bottomInset}
      boxRef={boxRef}
    />
  );
}

function assertDoubtConfig(config: ResolvedPostalCodeConfig): void {
  const { checkWords, staffWords, searchByStreet } = config;
  if (checkWords === undefined || staffWords === undefined || searchByStreet === undefined) {
    throw new Error('@12-apps/postal-code: the doubt needs config.checkWords, config.staffWords and config.searchByStreet');
  }
}

type Answer = { readonly question: string; readonly found: Found } | null;

/** Asks the street search for the doubt, and either takes its one code or keeps what it answered. */
async function runSearch(
  config: ResolvedPostalCodeConfig,
  address: PostalCodeAddress,
  question: string,
  setAnswer: (answer: Answer) => void,
  take: (candidate: PostalCodeCandidate) => void,
): Promise<void> {
  setAnswer({ question, found: { kind: 'searching' } });
  const reply = await askSearch(config, address);
  const next = foundOf(reply, address.street, address.neighborhood);
  if ('take' in next) return take(next.take);
  if (next.kind === 'failed' && !(typeof reply === 'object' && reply !== null && 'threw' in reply)) {
    reportFailure(config.report, { reason: next.reason });
  }
  setAnswer({ question, found: next.kind === 'failed' ? { kind: 'failed', reason: next.reason } : next });
}

/** The live doubt: the mismatch line, its two ways out and what the search answered. */
function LiveDoubt({
  config,
  address,
  onAddressChange,
  named,
  bottomInset,
  boxRef,
}: {
  readonly config: ResolvedPostalCodeConfig;
  readonly address: PostalCodeAddress;
  readonly onAddressChange: PostalCodeCheckProps['onAddressChange'];
  readonly named: PostalCodeNamed;
  readonly bottomInset: () => number;
  readonly boxRef: React.RefObject<HTMLDivElement | null>;
}): React.ReactElement | null {
  const { checkWords, country, testIdPrefix } = config;
  const ids = postalCodeCheckTestIds(testIdPrefix);
  const [answer, setAnswer] = useState<Answer>(null);
  if (checkWords === undefined) return null;
  const question = questionOf(address);
  // A search answers for the address it was asked: a changed code, street or town drops it.
  const found: Found = answer?.question === question ? answer.found : { kind: 'idle' };
  const take = (candidate: PostalCodeCandidate): void => {
    onAddressChange(candidatePatch(candidate, address, country), 'street-search');
  };
  const clear = (): void => onAddressChange({ postalCode: '' }, 'cleared');

  return (
    <Box ref={boxRef}>
      <Alert variant="warning" announce="polite" data-testid={ids.doubt}>
        <Stack gap={1}>
          <Text size="sm">{checkWords.mismatch(named.postalCode, named.street, named.town)}</Text>
          <Stack direction="row" gap={1} wrap>
            <Button
              size="sm"
              onClick={() => void runSearch(config, address, question, setAnswer, take)}
              disabled={found.kind === 'searching'}
              dataTestId={ids.find}
            >
              {checkWords.findPostalCode}
            </Button>
            <Button size="sm" variant="outline" onClick={clear} dataTestId={ids.clear}>
              {checkWords.clearPostalCode}
            </Button>
          </Stack>
          <FoundLines found={found} config={config} typed={address.street} onPick={take} bottomInset={bottomInset} />
        </Stack>
      </Alert>
    </Box>
  );
}

/** What the search answered: one row per code to pick, or why there is none. */
function FoundLines({
  found,
  config,
  typed,
  onPick,
  bottomInset,
}: {
  readonly found: Found;
  readonly config: ResolvedPostalCodeConfig;
  readonly typed: string;
  readonly onPick: (candidate: PostalCodeCandidate) => void;
  readonly bottomInset: () => number;
}): React.ReactElement | null {
  const ref = useRef<HTMLDivElement | null>(null);
  const insetRef = useRef(bottomInset);
  insetRef.current = bottomInset;
  // The answer opens below the alert: brought into view, clear of the host's pinned bar.
  useEffect(() => {
    if (found.kind !== 'idle' && found.kind !== 'searching') revealList(ref.current, insetRef.current);
  }, [found]);
  const { checkWords, staffWords } = config;
  if (checkWords === undefined || staffWords === undefined) return null;
  const ids = postalCodeCheckTestIds(config.testIdPrefix);
  if (found.kind === 'idle') return null;
  if (found.kind !== 'many') {
    const lines = {
      searching: staffWords.searching,
      none: checkWords.notFound,
      limited: staffWords.limited,
      failed: staffWords.searchFailed,
    };
    // Every answer is drawn in one grid cell, the others see-through: the line is as tall as the
    // tallest at this width, so a long host word never moves the form when the answer swaps.
    // The doubt's Alert is the one live region: the line carries no role of its own.
    return (
      <Box ref={ref} columns={1}>
        {[...new Set(Object.values(lines))].map((text) => (
          <Box key={text} area="1 / 1" opacity={0} aria-hidden="true">
            <Text as="p" size="xs">{text}</Text>
          </Box>
        ))}
        <Box area="1 / 1">
          <Text as="p" size="xs" data-testid={ids.found(found.kind)}>
            {lines[found.kind]}
          </Text>
        </Box>
      </Box>
    );
  }
  const { own, other } = splitByStreet(found.candidates, typed);
  const rows = (list: readonly PostalCodeCandidate[]): React.ReactElement[] =>
    list.map((candidate) => (
      <CandidateRow
        key={candidate.postalCode}
        line={candidateLine(candidate, config.country)}
        testId={ids.pick(candidate.postalCode)}
        marks={NO_MARKS}
        onPick={() => onPick(candidate)}
      />
    ));
  return (
    <Box ref={ref} dataTestId={ids.candidates}>
      <Stack gap={0.5}>
        <Label size="sm" weight="semibold">
          {own.length > 0 ? staffWords.pickPostalCode : checkWords.notFound}
        </Label>
        {rows(own)}
        {other.length > 0 && (
          <>
            <Label size="sm" weight="semibold" data-testid={ids.otherStreets}>
              {checkWords.otherStreets}
            </Label>
            {rows(other)}
          </>
        )}
      </Stack>
    </Box>
  );
}
