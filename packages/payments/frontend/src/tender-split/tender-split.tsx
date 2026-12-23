'use client';

import { Box, Button, LinearProgress, Stack, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { useMemo, useState } from 'react';

import { tintOf } from '../tint-of';
import type { TenderSplitCopy } from './copy';
import {
  readTenderSplit,
  withPicked,
  withTyped,
  withoutPicked,
  type TenderPick,
  type TenderSplitAnswer,
  type TenderSplitState,
} from './math';
import { PickedTender, TenderChoice, type TenderOption } from './tender-card';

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
export interface TenderSplitProps<T extends string> {
  readonly tenders: readonly TenderOption<T>[];
  /**
   * The bill, in whole cents of `currency` — its FULL price when tenders
   * carry their own (`TenderOption.priceCents`): each share is then priced
   * pro rata, and the bar and the confirm name the bill at the picks' prices.
   */
  readonly totalCents: number;
  readonly copy: TenderSplitCopy;
  /** BCP 47 tag every amount is formatted in, e.g. `pt-BR`. */
  readonly locale: string;
  /** ISO 4217 code, e.g. `BRL`. */
  readonly currency: string;
  readonly onConfirm: (answer: TenderSplitAnswer<T>) => void;
  /** Omit to render no cancel control. */
  readonly onCancel?: () => void;
  /**
   * Keep cancel and confirm in view while the panel scrolls: they stick to the
   * foot of the nearest scroller, on the paper colour, and in a panel under
   * 400px wide each takes a full row, the confirm on top. Tab order does not
   * change. Off by default: the actions follow the cards.
   */
  readonly pinActions?: boolean;
  /** Prefix of every test id — `<id>-option-<tender>`, `<id>-confirm`, … */
  readonly dataTestId?: string;
}

export function TenderSplit<T extends string>({
  tenders,
  totalCents,
  copy,
  locale,
  currency,
  onConfirm,
  onCancel,
  pinActions = false,
  dataTestId = 'tender-split',
}: TenderSplitProps<T>) {
  const [picks, setPicks] = useState<TenderPick<T>[]>([]);
  // The tender whose card was just removed: its choice takes the focus back,
  // so a keyboard never falls to the top of the dialog.
  const [removed, setRemoved] = useState<T | null>(null);
  const money = useMemo(() => moneyFormats(locale, currency), [locale, currency]);
  const changing = useMemo(
    () => new Set(tenders.filter((tender) => tender.givesChange).map((t) => t.id)),
    [tenders],
  );
  // A pick the host no longer offers (its list refetched mid-question) is not
  // on screen, so it is not sent either.
  const offered = picks.filter((pick) => tenders.some((tender) => tender.id === pick.tender));
  const priceOf = usePriceOf(tenders);
  const state = readTenderSplit(offered, totalCents, (tender) => changing.has(tender), priceOf);
  const lastPicked = offered[offered.length - 1]?.tender;
  return (
    <Stack spacing={2} data-testid={dataTestId}>
      <Progress state={state} totalCents={state.dueCents} copy={copy} money={money} testId={dataTestId} />
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1.25 }}>
        {tenders.map((tender) => {
          const pick = offered.find((candidate) => candidate.tender === tender.id);
          const shown = money.amount(state.amounts.get(tender.id) ?? 0);
          return pick === undefined ? (
            <TenderChoice
              key={tender.id}
              tender={tender}
              price={pricedCents(tender) === null ? null : money.full(pricedCents(tender)!)}
              testId={`${dataTestId}-option-${tender.id}`}
              autoFocus={tender.id === removed}
              onPick={() => setPicks((current) => withPicked(current, tender.id))}
            />
          ) : (
            <PickedTender
              key={tender.id}
              tender={tender}
              value={pick.typed ?? shown}
              shared={pick.typed === null}
              currencySign={money.sign}
              copy={copy}
              testId={`${dataTestId}-picked-${tender.id}`}
              autoFocus={tender.id === lastPicked}
              onType={(typed) => setPicks((current) => withTyped(current, tender.id, typed, shown))}
              onRemove={() => {
                setRemoved(tender.id);
                setPicks((current) => withoutPicked(current, tender.id));
              }}
            />
          );
        })}
      </Box>
      {state.changeCents > 0 ? (
        <ChangeLine cents={state.changeCents} copy={copy} money={money} testId={dataTestId} />
      ) : null}
      <Actions
        label={confirmText(state, state.dueCents, copy, money)}
        onConfirm={state.answer === null ? null : () => onConfirm(state.answer!)}
        onCancel={onCancel}
        copy={copy}
        pinned={pinActions}
        testId={dataTestId}
      />
    </Stack>
  );
}

/** A tender's usable price — a positive whole number of cents — or `null`. */
function pricedCents<T extends string>(tender: TenderOption<T>): number | null {
  const cents = tender.priceCents;
  return cents !== undefined && Number.isInteger(cents) && cents > 0 ? cents : null;
}

/**
 * The tenders' prices for the arithmetic (FUT-4416) — `undefined` when no
 * tender carries one, so an unpriced split answers in its old shape.
 */
function usePriceOf<T extends string>(tenders: readonly TenderOption<T>[]): ((tender: T) => number) | undefined {
  return useMemo(() => {
    if (!tenders.some((tender) => pricedCents(tender) !== null)) return undefined;
    const prices = new Map(tenders.map((tender) => [tender.id, pricedCents(tender) ?? Number.NaN]));
    return (tender: T) => prices.get(tender) ?? Number.NaN;
  }, [tenders]);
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
        bgcolor: alpha(tintOf(theme.palette.success), 0.12),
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
 */
const PINNED_FOOT_SX = {
  position: 'sticky',
  bottom: 0,
  zIndex: 2,
  bgcolor: 'background.paper',
  py: 1,
  container: 'tender-actions / inline-size',
} as const;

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
  testId,
}: {
  label: string;
  onConfirm: (() => void) | null;
  onCancel: (() => void) | undefined;
  copy: TenderSplitCopy;
  pinned: boolean;
  testId: string;
}) {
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
  return pinned ? <Box sx={PINNED_FOOT_SX}>{row}</Box> : row;
}

interface MoneyFormats {
  /** An amount with its currency sign — "R$ 82,00". */
  full: (cents: number) => string;
  /** An amount as it sits in a field — "82,00". */
  amount: (cents: number) => string;
  /** The currency sign alone — "R$". */
  sign: string;
}

function moneyFormats(locale: string, currency: string): MoneyFormats {
  const full = new Intl.NumberFormat(locale, { style: 'currency', currency });
  const amount = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const sign = full.formatToParts(0).find((part) => part.type === 'currency')?.value ?? currency;
  return {
    full: (cents) => full.format(cents / 100),
    amount: (cents) => amount.format(cents / 100),
    sign,
  };
}

function Progress<T extends string>({
  state,
  totalCents,
  copy,
  money,
  testId,
}: {
  state: TenderSplitState<T>;
  totalCents: number;
  copy: TenderSplitCopy;
  money: MoneyFormats;
  testId: string;
}) {
  const covered = state.outcome === 'READY';
  const percent = totalCents > 0 ? Math.min(100, (state.launchedCents / totalCents) * 100) : 0;
  return (
    <Stack spacing={0.75}>
      <LinearProgress
        variant="determinate"
        value={percent}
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

function confirmText<T extends string>(
  state: TenderSplitState<T>,
  totalCents: number,
  copy: TenderSplitCopy,
  money: MoneyFormats,
): string {
  switch (state.outcome) {
    case 'EMPTY':
      return copy.pickFirst;
    case 'INVALID':
      return copy.invalid;
    case 'SHORT':
      return copy.missing(money.full(state.restCents));
    case 'OVER':
      return copy.over(money.full(-state.restCents));
    case 'READY':
      return copy.confirm(money.full(totalCents));
  }
}
