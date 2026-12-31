/**
 * The change dialog's terms (FUT-9463), explorable with NO host: the screen
 * renders on invented words and figures, and Change opens the dialog on the
 * terms each story gives. Typed without Storybook's own types, which this
 * package does not depend on: a story is a title and a render. Facts with a line under the figure and small print;
 * the figures still read; a warning with its way out and the button held.
 */
import { account, formatDate, formatMoney, options, words } from "./__tests__/fixtures";
import { PlanBillingScreen } from "./plan-billing-screen";
import type { ChangeTerms, PlanBillingSlots } from "./types";
import type { JSX } from "react";

const slots: PlanBillingSlots = { cardForm: () => null, chargeStatus: null, identityRow: null };

const BASE: ChangeTerms = { title: "Move to Max now?", body: [], confirm: "Move to Max now" };

const FACTS: ChangeTerms = {
  ...BASE,
  facts: [
    { label: "Now", value: "$28.11", detail: "3 stores × $9.37 · 18 days to 2027-01-31" },
    { label: "Then", value: "$747.00 on 2027-02-01", detail: "3 stores × $249.00, every year" },
    { label: "Payment", value: "Card ending 4242" },
  ],
  note: "It applies once the payment is in. It cannot be undone, and the amount is not refunded.",
};

function Demo({ terms }: { terms: ChangeTerms }) {
  return (
    <PlanBillingScreen
      view={{ status: "ready", account, options }}
      words={{ ...words, dialog: { ...words.dialog, terms: () => terms } }}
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

export default { title: "Billing/ChangeDialog" };

/** The figures of the change, a line under two of them, and the small print. */
export const Facts: Story = { render: () => <Demo terms={FACTS} /> };

/** The figures are still being read: placeholders, and the button held. */
export const Loading: Story = { render: () => <Demo terms={{ ...BASE, loading: true }} /> };

/** The host refused the change: a warning with its way out, and the button drawn held. */
export const Refused: Story = {
  render: () => (
    <Demo
      terms={{
        ...BASE,
        alert: { text: "The network owes a charge. Pay it first.", action: { label: "Pay the open charge", onAction: () => undefined } },
        confirmDisabled: true,
      }}
    />
  ),
};

/** The button held with no warning, as when the figures could not be read. */
export const Held: Story = {
  render: () => <Demo terms={{ ...BASE, body: ["The charge could not be read now. Close and try again."], confirmDisabled: true }} />,
};
