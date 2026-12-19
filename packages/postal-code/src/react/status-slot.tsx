/**
 * The staff field's ONE line under the code: the lookup's line and the
 * required block's share it, one at a time.
 *
 * Every line it can show is drawn in the same grid cell, see-through and
 * hidden from screen readers, so the slot is as tall as its tallest line at
 * the current width (a line that wraps on a phone included). Only the current
 * line is drawn over them. So the fields below never move as the lines come
 * and go, and no blank line sits above or below the one shown. With
 * `statusReserveLines`, the slot holds that many blank lines instead, plus the
 * help line of a field that asks for its code (so the slot never shrinks
 * under it), and a longer line grows it. Staff only:
 * nothing here is on the storefront entry's graph.
 */

import { FormMessage } from '@12-apps/ui/form/Form';
import { Box } from '@12-apps/ui/layout/Box';
import type React from 'react';

import type { PostalCodeSearchStepWords, PostalCodeStaffWords, ResolvedPostalCodeConfig } from './config';
import { BlankLines, postalCodeTestIds } from './postal-code-field';
import { requiredBlockTestIds, requiredLine } from './required-block';
import type { PostalCodeStatus } from './types';
import type { StreetSearchState } from './use-street-search';

/** One line the slot can show. */
interface SlotLine {
  readonly text: string;
  readonly error: boolean;
  readonly testId: string;
}

/** The grid cell every line is drawn in, so they stack in one place. */
const ONE_CELL = '1 / 1';

/** The slot: the ghosts that hold its height, and the current line over them. */
function StatusSlot({
  id,
  ghosts,
  current,
  anchorRef,
  reserveLines,
}: {
  readonly id: string;
  readonly ghosts: readonly string[];
  /** Blank lines held in place of the ghosts (`statusReserveLines`). */
  readonly reserveLines: number | undefined;
  readonly current: SlotLine | null;
  readonly anchorRef: React.RefObject<HTMLElement | null>;
}): React.ReactElement {
  const hold = (node: HTMLDivElement | null): void => {
    anchorRef.current = node;
  };
  return (
    <Box ref={hold} id={id} dataTestId={id} role="status" aria-live="polite" columns={1}>
      {ghosts.map((text) => (
        <Box key={text} area={ONE_CELL} opacity={0} aria-hidden="true">
          <FormMessage>{text}</FormMessage>
        </Box>
      ))}
      {reserveLines !== undefined && reserveLines > 0 && (
        <Box area={ONE_CELL} opacity={0} aria-hidden="true" dataTestId={`${id}-room`}>
          <BlankLines lines={reserveLines} />
        </Box>
      )}
      {current !== null && (
        <Box key={`${current.testId}:${current.text}`} area={ONE_CELL}>
          <FormMessage error={current.error} dataTestId={current.testId}>
            {current.text}
          </FormMessage>
        </Box>
      )}
    </Box>
  );
}

const LOOKUP_LINES = ['loading', 'found', 'notFound', 'failed'] as const;

/** Every line the staff slot can show, each once. */
function ghostsOf(
  config: ResolvedPostalCodeConfig,
  words: PostalCodeStaffWords,
  step: PostalCodeSearchStepWords | undefined,
): readonly string[] {
  const all = [
    ...(step ? [step.filledFromStreet, step.noPostalCodeOn] : []),
    ...LOOKUP_LINES.map((status) => config.words[status]),
    words.help,
    words.searching,
    words.filled,
    words.searchFailed,
    words.limited,
  ];
  return [...new Set(all)];
}

/** The block's line: the on-request step's own (nothing is searched by itself), else the required block's. */
function blockLine(input: {
  readonly state: StreetSearchState;
  readonly postalCode: string;
  readonly words: PostalCodeStaffWords;
  readonly ticked: boolean;
  readonly marked: boolean;
  readonly step: PostalCodeSearchStepWords | undefined;
  readonly filled: boolean;
  readonly required: boolean;
}): string | null {
  const { state, postalCode, words, ticked, marked, step, filled, required } = input;
  if (step === undefined) return requiredLine(state, postalCode, words, { ticked, marked });
  if (ticked) return step.noPostalCodeOn;
  if (filled) return step.filledFromStreet;
  if (!required || marked) return null;
  return postalCode.trim() === '' ? words.help : null;
}

/**
 * The staff slot. The required block's line wins: it says where the code came
 * from (a street search, a pick), which a lookup of that same code would only
 * echo or, for a picked code the lookup does not know, contradict.
 */
export function StaffStatusSlot({
  config,
  words,
  status,
  anchorRef,
  state,
  postalCode,
  ticked,
  marked,
  step,
  filled = false,
  required = true,
  reserveLines,
}: {
  readonly config: ResolvedPostalCodeConfig;
  readonly words: PostalCodeStaffWords;
  /** The lookup's state, `idle` while the host shows its own error. */
  readonly status: PostalCodeStatus;
  readonly anchorRef: React.RefObject<HTMLElement | null>;
  readonly state: StreetSearchState;
  readonly postalCode: string;
  readonly ticked: boolean;
  readonly marked: boolean;
  /** The on-request step's words: its two lines are this slot's too. */
  readonly step?: PostalCodeSearchStepWords;
  /** On request: the code in the field is the one the step put there. */
  readonly filled?: boolean;
  /** On request the code may be optional: no help line then. */
  readonly required?: boolean;
  /** The lines the slot holds (`statusReserveLines`); default the tallest line it can show. */
  readonly reserveLines?: number | undefined;
}): React.ReactElement {
  const ids = postalCodeTestIds(config.testIdPrefix);
  const block = blockLine({ state, postalCode, words, ticked, marked, step, filled, required });
  let current: SlotLine | null = null;
  if (block !== null) {
    current = { text: block, error: state.kind === 'failed', testId: requiredBlockTestIds(config.testIdPrefix).line };
  } else if (status !== 'idle') {
    current = { text: config.words[status], error: status === 'notFound', testId: ids.line(status) };
  }
  // A set count still holds the help line a field that asks for its code shows while empty: it may wrap
  // past the count, and the slot must not shrink when a shorter lookup line takes its place.
  const asksForCode = step === undefined || required;
  const held = asksForCode ? [words.help] : [];
  const ghosts = reserveLines === undefined ? ghostsOf(config, words, step) : held;
  return <StatusSlot id={ids.status} ghosts={ghosts} current={current} anchorRef={anchorRef} reserveLines={reserveLines} />;
}
