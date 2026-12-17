/**
 * What a required postal code adds under the field: the line that says why it
 * is asked or what the street search is doing, the street's codes to pick
 * from, the "no postal code" box (with `allowNoPostalCode`) and, ticked, its
 * warning.
 *
 * Ticking is reversible and asks nothing: the warning is inline. Every word is
 * the host's (`staffWords`). Made of `@12-apps/ui` `form/*`, `Alert`, `Box`,
 * `Stack` and `Text` alone. Staff only: nothing here is on the storefront entry's graph.
 */

import { Alert } from '@12-apps/ui/data-display/Alert';
import { Checkbox } from '@12-apps/ui/form/Checkbox';
import { FormMessage } from '@12-apps/ui/form/Form';
import { Label } from '@12-apps/ui/form/Label';
import { Box } from '@12-apps/ui/layout/Box';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';
import type React from 'react';
import { useEffect, useRef, useState, type InputHTMLAttributes } from 'react';

import type { PostalCodeCandidate } from '../core/types';
import type { PostalCodeStaffWords } from './config';
import type { StreetSearchState } from './use-street-search';

/**
 * Attributes a host puts on each control of the block (a keyboard that walks
 * marked controls). Each candidate row and the box carry them on their one
 * focusable element.
 */
export type PostalCodeMarks = Readonly<Record<`data-${string}`, string>>;

/** The block's test ids, all under the form's prefix. */
export function requiredBlockTestIds(prefix: string): {
  readonly block: string;
  readonly line: string;
  readonly lineRoom: string;
  readonly candidates: string;
  readonly pick: (postalCode: string) => string;
  readonly noPostalCode: string;
  readonly noPostalCodeWarning: string;
} {
  return {
    block: `${prefix}-cep-required`,
    line: `${prefix}-cep-line`,
    lineRoom: `${prefix}-cep-line-room`,
    candidates: `${prefix}-cep-candidates`,
    pick: (postalCode) => `${prefix}-cep-pick-${postalCode}`,
    noPostalCode: `${prefix}-no-cep`,
    noPostalCodeWarning: `${prefix}-no-cep-warning`,
  };
}

/**
 * The line under the code: a failed search first (even under the host's own
 * mark: the person learns why nothing was found), then nothing under the mark;
 * else the search's state, or why the code is asked. Nothing while the codes
 * are listed: the list's own question takes the room.
 */
function requiredLine(
  state: StreetSearchState,
  postalCode: string,
  words: PostalCodeStaffWords,
  options: { readonly ticked: boolean; readonly marked: boolean },
): string | null {
  if (options.ticked) return null;
  if (state.kind === 'failed') return words.searchFailed;
  if (options.marked) return null;
  if (state.kind === 'searching') return words.searching;
  if (state.kind === 'filled') return words.filled;
  if (state.kind === 'many') return null;
  if (state.kind === 'limited') return words.limited;
  return postalCode.trim() === '' ? words.help : null;
}

/** A no-break space: one line's height with nothing to read (not copy, so not a word). */
const BLANK_LINE = String.fromCharCode(0xa0);

/** A gap between the revealed list and the scroller's edge, in pixels. */
const REVEAL_GAP_PX = 8;

/** The nearest ancestor that actually scrolls vertically, or null. */
function scrollerOf(element: HTMLElement): HTMLElement | null {
  const view = element.ownerDocument.defaultView;
  if (!view) return null;
  for (let node = element.parentElement; node !== null; node = node.parentElement) {
    if (/auto|scroll/.test(view.getComputedStyle(node).overflowY) && node.scrollHeight > node.clientHeight) return node;
  }
  return null;
}

/**
 * Brings `list` into its scroller's view, clear of what the host pins over the
 * scroller's bottom; where it does not fit, its START stays in view.
 */
function revealList(list: HTMLElement | null, bottomInset: () => number): void {
  const scroller = list === null ? null : scrollerOf(list);
  if (list === null || scroller === null) return;
  const box = list.getBoundingClientRect();
  const view = scroller.getBoundingClientRect();
  const top = view.top + REVEAL_GAP_PX;
  const bottom = view.bottom - bottomInset() - REVEAL_GAP_PX;
  const down = Math.min(box.bottom - bottom, box.top - top);
  if (down > 0) scroller.scrollBy?.({ top: down, behavior: 'smooth' });
  else if (box.top < top) scroller.scrollBy?.({ top: box.top - top, behavior: 'smooth' });
}

/** One candidate's line with its code in bold, kept on one line, the rest wrapping after it. */
function CandidateText({ line }: { readonly line: string }): React.ReactElement {
  const cut = line.indexOf(' · ');
  const code = cut < 0 ? line : line.slice(0, cut);
  return (
    <Text as="span" size="sm">
      <Text as="strong" size="sm" weight="bold" noWrap>
        {code}
      </Text>
      {cut < 0 ? null : line.slice(cut)}
    </Text>
  );
}

/**
 * One candidate as a row: ONE focusable control (Tab reaches it once), picked
 * by a click, Enter or Space, carrying the host's marks. Drawn here rather
 * than with `RowButton`, which drops `data-*` attributes.
 */
function CandidateRow({
  line,
  testId,
  marks,
  onPick,
}: {
  readonly line: string;
  readonly testId: string;
  readonly marks: PostalCodeMarks;
  readonly onPick: () => void;
}): React.ReactElement {
  const [hover, setHover] = useState(false);
  return (
    <Box
      {...marks}
      role="button"
      tabIndex={0}
      aria-label={line}
      data-testid={testId}
      px={1}
      py={1}
      radius="sm"
      cursor="pointer"
      bg={hover ? 'hover' : 'transparent'}
      focusRing={{ width: 2, color: 'primary' }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onClick={onPick}
      onKeyDown={(event: React.KeyboardEvent<HTMLElement>) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        onPick();
      }}
    >
      <CandidateText line={line} />
    </Box>
  );
}

/** The question and one row per code; nothing is filled until one is picked. */
function Candidates({
  candidates,
  lineOf,
  prefix,
  words,
  marks,
  bottomInset,
  onPick,
}: {
  readonly candidates: readonly PostalCodeCandidate[];
  readonly lineOf: (candidate: PostalCodeCandidate) => string;
  readonly prefix: string;
  readonly words: PostalCodeStaffWords;
  readonly marks: PostalCodeMarks;
  readonly bottomInset: () => number;
  readonly onPick: (candidate: PostalCodeCandidate) => void;
}): React.ReactElement {
  const ids = requiredBlockTestIds(prefix);
  const listRef = useRef<HTMLDivElement | null>(null);
  const insetRef = useRef(bottomInset);
  insetRef.current = bottomInset;
  // Shown once per list: the rows sit under the field, often below a phone's fold.
  useEffect(() => revealList(listRef.current, insetRef.current), [candidates]);
  return (
    <Box ref={listRef} dataTestId={ids.candidates}>
      <Stack gap={0.5}>
        <Label size="sm" weight="semibold">
          {words.pickPostalCode}
        </Label>
        {candidates.map((candidate) => (
          <CandidateRow
            key={candidate.postalCode}
            line={lineOf(candidate)}
            testId={ids.pick(candidate.postalCode)}
            marks={marks}
            onPick={() => onPick(candidate)}
          />
        ))}
      </Stack>
    </Box>
  );
}

const NO_MARKS: PostalCodeMarks = {};
const NO_INSET = (): number => 0;

interface RequiredBlockProps {
  readonly prefix: string;
  readonly words: PostalCodeStaffWords;
  readonly postalCode: string;
  readonly state: StreetSearchState;
  readonly lineOf: (candidate: PostalCodeCandidate) => string;
  readonly onPick: (candidate: PostalCodeCandidate) => void;
  /** The box is drawn only when the host allows going without a code. */
  readonly allowNoPostalCode: boolean;
  /** "No postal code" is ticked (`noPostalCodeTicked`). */
  readonly ticked: boolean;
  readonly onTick: (ticked: boolean) => void;
  /** The field carries the host's mark: the help line gives it the room. */
  readonly marked: boolean;
  readonly marks?: PostalCodeMarks;
  readonly bottomInset?: () => number;
}

/** The block's line as a live region; while empty it holds one line's room, so the form below never moves. */
function BlockLine({
  line,
  error,
  holdRoom,
  ids,
}: {
  readonly line: string | null;
  readonly error: boolean;
  /** Off while the codes are listed: the list's own question takes the room. */
  readonly holdRoom: boolean;
  readonly ids: ReturnType<typeof requiredBlockTestIds>;
}): React.ReactElement {
  return (
    <Box role="status" aria-live="polite">
      {line !== null && (
        <FormMessage error={error} dataTestId={ids.line}>
          {line}
        </FormMessage>
      )}
      {line === null && holdRoom && (
        <span aria-hidden="true" data-testid={ids.lineRoom}>
          <FormMessage>{BLANK_LINE}</FormMessage>
        </span>
      )}
    </Box>
  );
}

export function RequiredBlock({
  prefix,
  words,
  postalCode,
  state,
  lineOf,
  onPick,
  allowNoPostalCode,
  ticked,
  onTick,
  marked,
  marks = NO_MARKS,
  bottomInset = NO_INSET,
}: RequiredBlockProps): React.ReactElement {
  const ids = requiredBlockTestIds(prefix);
  const line = requiredLine(state, postalCode, words, { ticked, marked });
  const listed = !ticked && state.kind === 'many';
  return (
    <Box dataTestId={ids.block}>
      <Stack gap={1}>
        <BlockLine line={line} error={state.kind === 'failed'} holdRoom={!listed} ids={ids} />
        {listed && (
          <Candidates
            candidates={state.candidates}
            lineOf={lineOf}
            prefix={prefix}
            words={words}
            marks={marks}
            bottomInset={bottomInset}
            onPick={onPick}
          />
        )}
        {allowNoPostalCode && (
          <Checkbox
            label={words.noPostalCode}
            checked={ticked}
            onChange={(_event, on) => onTick(on)}
            dataTestId={ids.noPostalCode}
            inputProps={marks as InputHTMLAttributes<HTMLInputElement>}
          />
        )}
        {allowNoPostalCode && ticked && (
          <Alert variant="warning" announce="polite" data-testid={ids.noPostalCodeWarning}>
            {words.noPostalCodeWarning}
          </Alert>
        )}
      </Stack>
    </Box>
  );
}
