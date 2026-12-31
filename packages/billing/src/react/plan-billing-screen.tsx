import { ErrorState } from "@12-apps/ui/data-display/ErrorState";
import { Button } from "@12-apps/ui/form/Button";
import { Box } from "@12-apps/ui/layout/Box";
import { Card, CardContent } from "@12-apps/ui/layout/Card";
import { Skeleton } from "@12-apps/ui/layout/Skeleton";
import { Stack } from "@12-apps/ui/layout/Stack";
import { Text } from "@12-apps/ui/typography/Text";
import { useState } from "react";

import type { PlanTarget } from "../next-charge";
import { CardPanel } from "./card-panel";
import { ChangeDialog } from "./change-dialog";
import { HistoryCard } from "./history-card";
import { PlanCard } from "./plan-card";
import type { BillingAccount, PlanBillingScreenProps, PlanOption } from "./types";
import { usePending } from "./use-pending";

function LoadingView({ label }: { label: string }) {
  return (
    <Stack gap={2} dataTestId="billing-loading">
      <Box aria-label={label} role="status" />
      {["plan", "history"].map((key) => (
        <Card key={key} variant="outlined">
          <CardContent>
            <Stack gap={1}>
              <Skeleton variant="text" width="60%" />
              <Skeleton variant="rectangular" height={48} />
              <Skeleton variant="text" count={3} />
            </Stack>
          </CardContent>
        </Card>
      ))}
    </Stack>
  );
}

function ErrorView({ words, onRetry }: Pick<PlanBillingScreenProps, "words" | "onRetry">) {
  const retry = usePending(onRetry);
  return (
    <Stack gap={1} align="center" dataTestId="billing-error">
      <ErrorState message={words.error} />
      <Button
        variant="outline"
        loading={retry.pending}
        disabled={retry.pending}
        onClick={() => void retry.run()}
        dataTestId="billing-retry"
      >
        {words.retry}
      </Button>
    </Stack>
  );
}

/** A change to the month with no card on file (paid by Pix) needs a card first: the month takes nothing else. */
const needsCard = (account: BillingAccount, target: PlanTarget): boolean =>
  account.payment.method === "pix" &&
  target.kind === "PLAN" &&
  target.interval === "MONTH";

type CardStep = { kind: "replace" } | { kind: "before-change"; target: PlanTarget };

/** The card panel of one card step: a saved card closes it, and a change waiting on the card is then committed. */
function CardStepPanel({
  step,
  words,
  cardForm,
  onClose,
  onCommit,
}: {
  step: CardStep;
  words: PlanBillingScreenProps["words"]["cardPanel"];
  cardForm: PlanBillingScreenProps["slots"]["cardForm"];
  onClose: () => void;
  onCommit: (target: PlanTarget) => void;
}) {
  return (
    <CardPanel
      words={words}
      cardForm={cardForm}
      onCancel={onClose}
      onSaved={() => {
        onClose();
        if (step.kind === "before-change") onCommit(step.target);
      }}
    />
  );
}

/**
 * The change dialog and the card step of one ready screen: which is open, and the change commit both end in. A card
 * step opened from the dialog takes its place, since a panel opens under a modal dialog.
 */
function useChangeSteps(onScheduleChange: PlanBillingScreenProps["onScheduleChange"]) {
  const [changing, setChanging] = useState(false);
  const [cardStep, setCardStep] = useState<CardStep | null>(null);
  const schedule = usePending(onScheduleChange);
  const commit = async (target: PlanTarget) => {
    const marked = await schedule.run(target);
    if (marked) setChanging(false);
    return marked;
  };
  const toCardStep = (step: CardStep) => {
    setChanging(false);
    setCardStep(step);
  };
  return { changing, setChanging, cardStep, setCardStep, toCardStep, schedule, commit };
}

function ReadyView({
  account,
  options,
  words,
  formatMoney,
  formatDate,
  slots,
  onScheduleChange,
  onUndoChange,
}: Omit<PlanBillingScreenProps, "view" | "onRetry"> & {
  account: BillingAccount;
  options: readonly PlanOption[];
}) {
  const { changing, setChanging, cardStep, setCardStep, toCardStep, schedule, commit } = useChangeSteps(onScheduleChange);
  const undo = usePending(onUndoChange);
  const [cardChangeFailed, setCardChangeFailed] = useState(false);

  return (
    <Stack gap={2}>
      {slots.chargeStatus}
      <PlanCard
        account={account}
        words={words}
        formatMoney={formatMoney}
        formatDate={formatDate}
        identityRow={slots.identityRow}
        planNotice={slots.planNotice}
        undoPending={undo.pending}
        onUndo={() => void undo.run()}
        onChangeCard={() => setCardStep({ kind: "replace" })}
        onAddCard={words.addCard === undefined ? undefined : () => setCardStep({ kind: "replace" })}
        changePending={schedule.pending}
        changeFailed={cardChangeFailed}
        onChangePlan={() => {
          setCardChangeFailed(false);
          setChanging(true);
        }}
      />
      <HistoryCard history={account.history} words={words} formatMoney={formatMoney} formatDate={formatDate} />
      <Text size="sm" color="secondary">
        {words.footnote}
      </Text>
      {changing ? (
        <ChangeDialog
          plan={account.plan}
          options={options}
          words={words.dialog}
          pending={schedule.pending}
          onClose={() => setChanging(false)}
          onConfirm={(target) => {
            if (!needsCard(account, target)) return void commit(target);
            toCardStep({ kind: "before-change", target });
          }}
          // A refusal asked for a card: the same card step, in the dialog's place.
          onCardStep={(target, thenChange) => toCardStep(thenChange ? { kind: "before-change", target } : { kind: "replace" })}
        />
      ) : null}
      {cardStep ? (
        <CardStepPanel
          step={cardStep}
          words={words.cardPanel}
          cardForm={slots.cardForm}
          onClose={() => setCardStep(null)}
          // No dialog is left to show a rejection, so the card under the change row does.
          onCommit={(target) => void commit(target).then((marked) => setCardChangeFailed(!marked))}
        />
      ) : null}
    </Stack>
  );
}

/**
 * The plan-and-billing screen: one column of two cards. It computes nothing and
 * words nothing — the host hands it every figure, word and formatter.
 */
export function PlanBillingScreen({ view, ...props }: PlanBillingScreenProps) {
  if (view.status === "loading") return <LoadingView label={props.words.loading} />;
  if (view.status === "error") return <ErrorView words={props.words} onRetry={props.onRetry} />;
  return <ReadyView {...props} account={view.account} options={view.options} />;
}
