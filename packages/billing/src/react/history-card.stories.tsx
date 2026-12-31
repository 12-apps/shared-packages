/**
 * A charge waiting for its payment (FUT-9463), explorable with NO host: its
 * row's chip and button, the other rows' chips, and the host's line in the plan
 * card. Typed without Storybook's own types, as the dialog's stories are.
 */
import { account, formatDate, formatMoney, options, words } from "./__tests__/fixtures";
import { PlanBillingScreen } from "./plan-billing-screen";
import type { BillingAccount, HistoryRow, PlanBillingSlots } from "./types";
import { Text } from "@12-apps/ui/typography/Text";
import type { JSX } from "react";

const OPEN: HistoryRow = {
  id: "up",
  date: new Date("2026-12-30T12:00:00Z"),
  planName: "Max",
  interval: "YEAR",
  units: 3,
  status: "pending",
  amountCents: 2811,
  badge: { label: "awaiting payment", tone: "info" },
  action: { label: "Pay with Pix", onAction: () => undefined },
};

function Demo({ history, notice }: { history: readonly HistoryRow[]; notice?: string }): JSX.Element {
  const slots: PlanBillingSlots = {
    cardForm: () => null,
    chargeStatus: null,
    identityRow: null,
    planNotice: notice === undefined ? null : <Text size="sm" color="secondary">{notice}</Text>,
  };
  const shown: BillingAccount = { ...account, history };
  return (
    <PlanBillingScreen
      view={{ status: "ready", account: shown, options }}
      words={words}
      formatMoney={formatMoney}
      formatDate={formatDate}
      slots={slots}
      onScheduleChange={async () => undefined}
      onUndoChange={async () => undefined}
      onRetry={async () => undefined}
    />
  );
}

interface Story {
  render(): JSX.Element;
}

export default { title: "Billing/HistoryCard" };

/** An upgrade waiting for its Pix: the chip, the button and the plan card's line. */
export const AwaitingPayment: Story = {
  render: () => <Demo history={[OPEN, ...account.history]} notice="Move to Max waiting for a $28.11 payment." />,
};

/** The upgrade paid: a success chip, no button. */
export const Paid: Story = {
  render: () => <Demo history={[{ ...OPEN, status: "paid", badge: { label: "paid", tone: "success" }, action: undefined }, ...account.history]} />,
};

/** The Pix lapsed: a neutral chip, never a red one. */
export const Expired: Story = {
  render: () => <Demo history={[{ ...OPEN, status: "failed", badge: { label: "expired", tone: "neutral" }, action: undefined }, ...account.history]} />,
};
