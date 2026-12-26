import { Progress as ProgressBar } from '@12-apps/ui/data-display/Progress';
import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import { ScrollArea } from '@12-apps/ui/layout/ScrollArea';
import { Text } from '@12-apps/ui/typography/Text';
import { useEffect, useRef, type ComponentRef } from 'react';

import type { TenderSplitCopy } from './copy';
import type { TenderSplitState } from './math';
import { PickedTender, TenderChoice } from './tender-cards.native';
import { confirmText, HEADING_STACKS_BELOW, launchedPercent, type MoneyFormats, type TenderSplitProps } from './tender-split.base';
import { useTenderSplit } from './use-tender-split';

export type { TenderSplitProps };

/** Under this width the pinned actions stack, the confirm on top. */
const NARROW_PINNED_ACTIONS = 400;
/** The same for the actions in the flow: beside the cancel, a figure would break across two lines. */
const NARROW_ACTIONS = 300;

/**
 * "How was it paid?" on a device: the web panel's cards, words and cents (the
 * rule is in `./math`, the state in `./use-tender-split`), drawn with
 * `@12-apps/ui`. It opens no overlay of its own, so the hardware back button
 * belongs to the host's sheet or screen.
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
  const panel = (
    <Box direction="column" gap={2}>
      <Progress state={state} copy={copy} money={money} testId={dataTestId} />
      <Box columns={2} gap={1.25}>
        {cards.map((card) => (
          // The grid stretches a `Box`, so a card is as tall as the one beside it.
          <Box key={card.tender.id} direction="column" minWidth={0}>
            {card.picked ? (
              <PickedTender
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
                tender={card.tender}
                headingStacksBelow={headingStacksBelow}
                price={card.price}
                testId={`${dataTestId}-option-${card.tender.id}`}
                autoFocus={card.autoFocus}
                onPick={card.onPick}
              />
            )}
          </Box>
        ))}
      </Box>
      {state.changeCents > 0 ? (
        <ChangeLine cents={state.changeCents} copy={copy} money={money} testId={dataTestId} />
      ) : null}
      {beforeActions}
    </Box>
  );
  const { answer } = state;
  return (
    <Box direction="column" gap={pinActions ? 0 : 2} testID={dataTestId} {...(pinActions ? { shrink: 1, minHeight: 0 } : {})}>
      {pinActions ? (
        <ScrollArea regionLabel={copy.progressLabel} testId={`${dataTestId}-cards`}>
          {panel}
        </ScrollArea>
      ) : (
        panel
      )}
      <Actions
        label={confirmText(state, state.dueCents, copy, money)}
        onConfirm={answer === null ? null : () => onConfirm(answer)}
        onCancel={onCancel}
        copy={copy}
        pinned={pinActions}
        focusConfirm={focusConfirm}
        onConfirmFocused={onConfirmFocused}
        testId={dataTestId}
      />
    </Box>
  );
}

/** The bar, and under it what is recorded and what is still missing. */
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
  return (
    <Box direction="column" gap={0.75}>
      <ProgressBar
        size="lg"
        value={launchedPercent(state)}
        color={state.outcome === 'READY' ? 'success' : 'primary'}
        aria-label={copy.progressLabel}
      />
      <Box direction="row" justify="between" gap={1}>
        <Box shrink={1} minWidth={0}>
          <Text variant="caption" fade={false} color="secondary" tabularNums testID={`${testId}-launched`}>
            {copy.launchedLabel} <Text variant="caption" fade={false} weight="bold" tabularNums>{money.full(state.launchedCents)}</Text>
          </Text>
        </Box>
        <Box shrink={1} minWidth={0}>
          <Rest state={state} copy={copy} money={money} testId={`${testId}-rest`} />
        </Box>
      </Box>
    </Box>
  );
}

/** What is left of the bill: covered, passed, or how much is missing. */
function Rest<T extends string>({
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
  if (state.outcome === 'READY') {
    return (
      <Text variant="caption" fade={false} color="success" weight="medium" testID={testId}>
        {copy.coveredLabel}
      </Text>
    );
  }
  if (state.restCents < 0) {
    return (
      <Text variant="caption" fade={false} color="danger" align="end" tabularNums testID={testId}>
        {copy.over(money.full(-state.restCents))}
      </Text>
    );
  }
  return (
    <Text variant="caption" fade={false} color="secondary" align="end" tabularNums testID={testId}>
      {copy.missingLabel} <Text variant="caption" fade={false} weight="bold" tabularNums>{money.full(state.restCents)}</Text>
    </Text>
  );
}

/** The change to hand back, on its own tinted line. */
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
      testID={`${testId}-change`}
      direction="row"
      justify="between"
      gap={1}
      px={1.5}
      py={1}
      radius={4}
      tint={{ color: 'success', alpha: 0.12 }}
    >
      <Box shrink={1} minWidth={0}>
        <Text color="success" ink="onTint" weight="medium">
          {copy.changeLabel}
        </Text>
      </Box>
      <Text color="success" ink="onTint" weight="medium" tabularNums>
        {money.full(cents)}
      </Text>
    </Box>
  );
}

/** Cancel (when the host handles it) and the confirm that names the figure. */
function Actions({
  label,
  onConfirm,
  onCancel,
  copy,
  pinned,
  focusConfirm,
  onConfirmFocused,
  testId,
}: {
  label: string;
  onConfirm: (() => void) | null;
  onCancel: (() => void) | undefined;
  copy: TenderSplitCopy;
  pinned: boolean;
  /** The confirm takes the focus now, when it can be pressed. */
  focusConfirm: boolean;
  onConfirmFocused: () => void;
  testId: string;
}) {
  const confirm = useRef<ComponentRef<typeof Button>>(null);
  const ready = onConfirm !== null;
  useEffect(() => {
    if (!focusConfirm) return;
    // One try, right after the pick: a confirm that only opens later takes no focus from what is being typed.
    if (ready) confirm.current?.focus();
    onConfirmFocused();
  }, [focusConfirm, ready, onConfirmFocused]);
  const row = (
    <Box
      direction="row"
      justify={onCancel ? 'between' : 'end'}
      gap={1}
      below={{ width: pinned ? NARROW_PINNED_ACTIONS : NARROW_ACTIONS, container: 'tender-actions', direction: 'column-reverse' }}
    >
      {onCancel ? (
        <Box direction="column" justify="center" shrink={0}>
          <Button variant="text" color="neutral" fullWidth onClick={onCancel} testID={`${testId}-cancel`}>
            {copy.cancel}
          </Button>
        </Box>
      ) : null}
      <Box shrink={1} minWidth={0}>
        <Button
          ref={confirm}
          variant="solid"
          color="primary"
          fullWidth
          wrapLabel
          disabled={onConfirm === null}
          onClick={onConfirm ?? undefined}
          testID={`${testId}-confirm`}
        >
          {label}
        </Button>
      </Box>
    </Box>
  );
  return (
    <Box container="tender-actions" {...(pinned ? { bg: 'paper' as const, py: 1, shrink: 0 } : {})}>
      {row}
    </Box>
  );
}
