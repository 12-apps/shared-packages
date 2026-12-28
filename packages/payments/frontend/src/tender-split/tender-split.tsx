'use client';

import { Box, Button, LinearProgress, Stack, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { useEffect, useRef, type RefObject } from 'react';

import type { TenderSplitCopy } from './copy';
import type { TenderSplitState } from './math';
import { PickedTender, TenderChoice } from './tender-card';
import { confirmText, HEADING_STACKS_BELOW, launchedPercent, type MoneyFormats, type TenderSplitProps } from './tender-split.base';
import { usePinnedFoot, type PinnedFootRoom } from './use-pinned-foot';
import { useTenderSplit } from './use-tender-split';

export type { TenderSplitProps };

/**
 * "How was it paid?" for money taken in person — one screen whatever the mix.
 *
 * The tenders are cards. Tapping one picks it and it takes the bill; tapping a
 * second splits the bill between the two, a third in three, the leftover cent
 * going to the last one tapped. Typing into a card fixes that amount, and the
 * cards still automatic share what it leaves; only removing the card lets a
 * typed amount go (the rule, and what is sent, are in `./math`). A bar above
 * says how much is recorded and how much is missing, and the confirm names the
 * same figure, so it is never a disabled button with no reason on it.
 *
 * The component knows no store and no language: the host passes its tenders
 * (names, glyphs, which one gives change), the words, and the locale and
 * currency every amount is formatted in. It renders no dialog chrome either —
 * a host puts it inside its own dialog, sheet or page.
 */
export function TenderSplit<T extends string>({
  tenders,
  totalCents,
  copy,
  locale,
  currency,
  onConfirm,
  onCancel,
  pinActions = false,
  picks,
  onPicks,
  beforeActions,
  headingStacksBelow = HEADING_STACKS_BELOW,
  initialPick,
  dataTestId = 'tender-split',
}: TenderSplitProps<T>) {
  const { state, money, cards, focusConfirm, onConfirmFocused } = useTenderSplit({ tenders, totalCents, locale, currency, picks, onPicks, initialPick });
  const { foot, room } = usePinnedFoot(pinActions);
  return (
    <Stack spacing={2} data-testid={dataTestId} sx={pinActions ? clearOfFootSx(room) : undefined}>
      <Progress state={state} copy={copy} money={money} testId={dataTestId} />
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1.25 }}>
        {cards.map((card) =>
          card.picked ? (
            <PickedTender
              key={card.tender.id}
              tender={card.tender}
              headingStacksBelow={headingStacksBelow}
              value={card.value}
              shared={card.shared}
              currencySign={money.sign}
              copy={copy}
              testId={`${dataTestId}-picked-${card.tender.id}`}
              autoFocus={card.autoFocus}
              onType={card.onType}
              onRemove={card.onRemove}
            />
          ) : (
            <TenderChoice
              key={card.tender.id}
              tender={card.tender}
              headingStacksBelow={headingStacksBelow}
              price={card.price}
              testId={`${dataTestId}-option-${card.tender.id}`}
              autoFocus={card.autoFocus}
              onPick={card.onPick}
            />
          ),
        )}
      </Box>
      {state.changeCents > 0 ? (
        <ChangeLine cents={state.changeCents} copy={copy} money={money} testId={dataTestId} />
      ) : null}
      {beforeActions}
      <Actions
        label={confirmText(state, state.dueCents, copy, money)}
        onConfirm={state.answer === null ? null : () => onConfirm(state.answer!)}
        onCancel={onCancel}
        copy={copy}
        pinned={pinActions}
        foot={foot}
        room={room}
        focusConfirm={focusConfirm}
        onConfirmFocused={onConfirmFocused}
        testId={dataTestId}
      />
    </Stack>
  );
}

function ChangeLine({
  cents,
  copy,
  money,
  testId,
}: {
  cents: number;
  copy: TenderSplitCopy;
  money: MoneyFormats;
  testId: string;
}) {
  return (
    <Box
      data-testid={`${testId}-change`}
      sx={(theme) => ({
        display: 'flex',
        justifyContent: 'space-between',
        px: 1.5,
        py: 1,
        borderRadius: 1,
        bgcolor: alpha(theme.palette.success.main, 0.12),
        color: 'success.main',
        fontWeight: 500,
        fontVariantNumeric: 'tabular-nums',
      })}
    >
      <span>{copy.changeLabel}</span>
      <span>{money.full(cents)}</span>
    </Box>
  );
}

/**
 * The foot that holds pinned actions. It is its own inline-size container
 * because a host may flatten the panel's root (`display: contents`), and a
 * container cannot query itself, so the row that restacks sits inside it.
 *
 * `zIndex` is 2, the lowest that wins over a control scrolled under the foot:
 * MUI puts a radio's or a checkbox's invisible input at 1, and at an equal
 * z-index the later in the DOM takes the tap. Dialogs, menus and tooltips sit
 * at 1000 and up, so the foot stays under them.
 *
 * It paints what the surface around it paints: in dark mode MUI draws a raised
 * Paper as its colour plus `--Paper-overlay`, so the colour alone would be a
 * darker band on a dialog. Outside a Paper the variable is unset.
 */
const PINNED_FOOT_SX = {
  position: 'sticky',
  bottom: 0,
  zIndex: 2,
  bgcolor: 'background.paper',
  backgroundImage: 'var(--Paper-overlay, none)',
  // An outlined Paper has no lift of its own, and leaves the one of a raised Paper around it to be inherited.
  '.MuiPaper-outlined &': { backgroundImage: 'none' },
  '.MuiPaper-outlined .MuiPaper-elevation &': { backgroundImage: 'var(--Paper-overlay, none)' },
  py: 1,
  container: 'tender-actions / inline-size',
} as const;

/**
 * The foot also covers the scroller's bottom padding under it, where a cut
 * strip of the content would show. The cover is a part of the foot, so it takes
 * the tap too: a shadow would hide a card and still let a tap reach it. Out of
 * the flow, it changes neither the foot's height nor what there is to scroll.
 */
const pinnedFootSx = ({ cover }: PinnedFootRoom) => ({
  ...PINNED_FOOT_SX,
  '&::after': { content: '""', position: 'absolute', top: '100%', left: 0, right: 0, height: `${cover}px`, bgcolor: 'inherit', backgroundImage: 'inherit' },
});

/**
 * What a pinned foot asks of the content it covers: a control that takes the
 * keyboard focus is scrolled clear of the foot. The foot itself, the last
 * child, asks for nothing. The host's own controls after the panel count too:
 * in a flattened panel they scroll under the same foot.
 *
 * The vertical clip ends the foot's cover where the panel ends, so it never
 * hides what a host draws after the panel, nor takes its taps. `clip` makes no
 * scroller, so the foot still sticks to the host's. A flattened panel has no box
 * to clip: there the cover ends at the next thing the host draws after the foot
 * (`./use-pinned-foot`).
 */
const clearOfFootSx = ({ height, below }: PinnedFootRoom) => ({
  overflowY: 'clip',
  '& > :not(:last-child), & > :not(:last-child) *, & ~ *, & ~ * *': { scrollMarginBottom: `${height + below}px` },
});

/** Under 400px of foot: one action per row, the confirm drawn on top. */
const STACKED_WHEN_NARROW_SX = {
  '@container tender-actions (max-width: 399.98px)': { flexDirection: 'column-reverse', alignItems: 'stretch' },
} as const;

/** Cancel (when the host handles it) and the confirm that names the figure. */
function Actions({
  label,
  onConfirm,
  onCancel,
  copy,
  pinned,
  foot,
  room,
  focusConfirm,
  onConfirmFocused,
  testId,
}: {
  label: string;
  onConfirm: (() => void) | null;
  onCancel: (() => void) | undefined;
  copy: TenderSplitCopy;
  pinned: boolean;
  foot: RefObject<HTMLDivElement | null>;
  room: PinnedFootRoom;
  /** The confirm takes the focus now, when it can be pressed. */
  focusConfirm: boolean;
  onConfirmFocused: () => void;
  testId: string;
}) {
  const confirm = useRef<HTMLButtonElement>(null);
  const ready = onConfirm !== null;
  useEffect(() => {
    if (!focusConfirm) return;
    // One try, right after the pick: a confirm that only opens later takes no focus from what is being typed.
    if (ready) confirm.current?.focus();
    onConfirmFocused();
  }, [focusConfirm, ready, onConfirmFocused]);
  const row = (
    <Box
      sx={{
        display: 'flex',
        justifyContent: onCancel ? 'space-between' : 'flex-end',
        gap: 1,
        ...(pinned ? STACKED_WHEN_NARROW_SX : {}),
      }}
    >
      {onCancel ? (
        <Button
          variant="text"
          color="inherit"
          onClick={onCancel}
          data-testid={`${testId}-cancel`}
          sx={{ textTransform: 'none' }}
        >
          {copy.cancel}
        </Button>
      ) : null}
      <Button
        ref={confirm}
        variant="contained"
        disabled={onConfirm === null}
        onClick={onConfirm ?? undefined}
        data-testid={`${testId}-confirm`}
        // The confirm reads a sentence with a figure in it — "Falta R$ 2,00" —
        // which MUI's default capitals would shout.
        sx={{ textTransform: 'none' }}
      >
        {label}
      </Button>
    </Box>
  );
  return pinned ? (
    <Box ref={foot} sx={pinnedFootSx(room)}>
      {row}
    </Box>
  ) : (
    row
  );
}

function Progress<T extends string>({
  state,
  copy,
  money,
  testId,
}: {
  state: TenderSplitState<T>;
  copy: TenderSplitCopy;
  money: MoneyFormats;
  testId: string;
}) {
  const covered = state.outcome === 'READY';
  return (
    <Stack spacing={0.75}>
      <LinearProgress
        variant="determinate"
        value={launchedPercent(state)}
        color={covered ? 'success' : 'primary'}
        aria-label={copy.progressLabel}
        sx={{ height: 8, borderRadius: 1 }}
      />
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
        <Typography variant="caption" color="text.secondary" data-testid={`${testId}-launched`}>
          {copy.launchedLabel} <b>{money.full(state.launchedCents)}</b>
        </Typography>
        <RestLabel state={state} copy={copy} money={money} testId={testId} />
      </Box>
    </Stack>
  );
}

function RestLabel<T extends string>({
  state,
  copy,
  money,
  testId,
}: {
  state: TenderSplitState<T>;
  copy: TenderSplitCopy;
  money: MoneyFormats;
  testId: string;
}) {
  const id = `${testId}-rest`;
  if (state.outcome === 'READY') {
    return (
      <Typography variant="caption" color="success.main" fontWeight={500} data-testid={id}>
        {copy.coveredLabel}
      </Typography>
    );
  }
  if (state.restCents < 0) {
    return (
      <Typography variant="caption" color="error" data-testid={id}>
        {copy.over(money.full(-state.restCents))}
      </Typography>
    );
  }
  return (
    <Typography variant="caption" color="text.secondary" data-testid={id}>
      {copy.missingLabel} <b>{money.full(state.restCents)}</b>
    </Typography>
  );
}
