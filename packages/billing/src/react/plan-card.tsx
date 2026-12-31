import { Button } from "@12-apps/ui/form/Button";
import { Box } from "@12-apps/ui/layout/Box";
import { Card, CardContent } from "@12-apps/ui/layout/Card";
import { Stack } from "@12-apps/ui/layout/Stack";
import { Text } from "@12-apps/ui/typography/Text";
import type { ReactNode } from "react";

import { Row } from "./row";
import type { BillingAccount, PlanBillingWords } from "./types";

interface PlanCardProps {
  account: BillingAccount;
  words: PlanBillingWords;
  formatMoney(cents: number): string;
  formatDate(date: Date): string;
  identityRow: ReactNode;
  /** The host's line under the plan; absent or `null` for none. */
  planNotice?: ReactNode;
  undoPending: boolean;
  /** A change is being marked: the dialog that asked for it may already be gone. */
  changePending: boolean;
  changeFailed: boolean;
  onUndo(): void;
  onChangeCard(): void;
  /** Opens the same card panel from the Pix row; the row offers no card without it. */
  onAddCard?: () => void;
  onChangePlan(): void;
}

function Total({ account, words, formatMoney }: Pick<PlanCardProps, "account" | "words" | "formatMoney">) {
  return (
    <Stack gap={0.5}>
      <Text size="sm" color="secondary">
        {words.planLine(account.plan)}
      </Text>
      <Box direction="row" align="baseline" wrap gap={1}>
        <Text variant="figure" tabularNums dataTestId="billing-total">
          {formatMoney(account.totalCents)}
        </Text>
        <Text color="secondary">{words.perInterval(account.plan.interval)}</Text>
      </Box>
      <Text size="sm" color="secondary" dataTestId="billing-breakdown">
        {words.breakdown(account.units, formatMoney(account.unitPriceCents))}
      </Text>
    </Stack>
  );
}

function Pending({
  account,
  words,
  formatDate,
  undoPending,
  onUndo,
}: Pick<PlanCardProps, "account" | "words" | "formatDate" | "undoPending" | "onUndo">) {
  if (!account.scheduled) return null;
  return (
    <Box direction="row" align="center" justify="between" gap={2} dataTestId="billing-pending">
      <Stack gap={0.5} flex={1} minWidth={0}>
        <Text weight="semibold">
          {words.pendingTitle(account.scheduled.target, formatDate(account.scheduled.effectiveAt))}
        </Text>
        <Text size="sm" color="secondary">
          {words.pendingDetail}
        </Text>
      </Stack>
      <Button variant="text" loading={undoPending} disabled={undoPending} onClick={onUndo} dataTestId="billing-undo">
        {words.undo}
      </Button>
    </Box>
  );
}

function NextChargeRow({
  account,
  words,
  formatMoney,
  formatDate,
}: Pick<PlanCardProps, "account" | "words" | "formatMoney" | "formatDate">) {
  const { nextCharge, scheduled } = account;
  if (!nextCharge) {
    return (
      <Row
        dataTestId="billing-next-charge"
        title={words.noNextChargeTitle}
        detail={words.noNextChargeDetail(scheduled ? formatDate(scheduled.effectiveAt) : null)}
        end={null}
      />
    );
  }
  return (
    <Row
      dataTestId="billing-next-charge"
      title={words.nextChargeTitle(formatDate(nextCharge.date))}
      detail={words.nextChargeDetail}
      end={
        <Text weight="bold" tabularNums noWrap>
          {formatMoney(nextCharge.amountCents)}
        </Text>
      }
    />
  );
}

/** Change the card paid with, or add a first one where the account pays by Pix and the screen offers it. */
function PaymentAction({
  account,
  words,
  onChangeCard,
  onAddCard,
}: Pick<PlanCardProps, "account" | "words" | "onChangeCard" | "onAddCard">) {
  if (account.payment.method === "card") {
    return (
      <Button variant="text" onClick={onChangeCard} dataTestId="billing-change-card">
        {words.changeCard}
      </Button>
    );
  }
  if (onAddCard === undefined || words.addCard === undefined) return null;
  return (
    <Button variant="text" onClick={onAddCard} dataTestId="billing-add-card">
      {words.addCard}
    </Button>
  );
}

/** The plan and its total, then the next charge, the card and the change of plan as rows. */
export function PlanCard(props: PlanCardProps) {
  const { account, words, identityRow, planNotice, changePending, changeFailed, onChangeCard, onAddCard, onChangePlan } = props;
  return (
    <Card variant="outlined" dataTestId="billing-plan-card">
      <CardContent>
        <Stack gap={2}>
          <Total {...props} />
          <Pending {...props} />
          {planNotice ?? null}
          <NextChargeRow {...props} />
          <Row
            dataTestId="billing-payment"
            title={words.paymentTitle(account.payment)}
            detail={words.paymentDetail}
            end={<PaymentAction account={account} words={words} onChangeCard={onChangeCard} onAddCard={onAddCard} />}
          />
          <Row
            dataTestId="billing-change-row"
            title={words.changeRowTitle}
            detail={words.changeRowDetail}
            end={
              <Button
                variant="text"
                loading={changePending}
                disabled={changePending}
                onClick={onChangePlan}
                dataTestId="billing-change-plan"
              >
                {words.change}
              </Button>
            }
          />
          {changeFailed ? (
            <Text size="sm" color="danger" role="alert">
              {words.changeFailed}
            </Text>
          ) : null}
          {identityRow}
        </Stack>
      </CardContent>
    </Card>
  );
}
