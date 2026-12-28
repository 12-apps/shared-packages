/** A host's words and figures, invented. Nothing here is the package's. */
import type { BillingAccount, PlanBillingWords, PlanOption } from "../types";

export const formatMoney = (cents: number): string => `$${(cents / 100).toFixed(2)}`;
export const formatDate = (date: Date): string => date.toISOString().slice(0, 10);

export const words: PlanBillingWords = {
  planLine: (plan) => `${plan.name} ${plan.interval}`,
  perInterval: (interval) => `per ${interval}`,
  breakdown: (units, unitPrice) => `${units} x ${unitPrice}`,
  nextChargeTitle: (date) => `Next charge on ${date}`,
  nextChargeDetail: "Joining before then is free.",
  noNextChargeTitle: "No next charge",
  noNextChargeDetail: (date) => `Valid until ${date ?? "-"}`,
  paymentTitle: (payment) => (payment.method === "card" ? `Card ending ${payment.lastDigits}` : "Paid by Pix"),
  paymentDetail: "Paid by the account",
  changeCard: "Replace card",
  changeRowTitle: "Change plan",
  changeRowDetail: "Period or free",
  change: "Change",
  changeFailed: "The change was not marked. Try again.",
  pendingTitle: (target, date) =>
    target.kind === "FREE" ? `Moves to free on ${date}` : `Moves to ${target.plan} ${target.interval} on ${date}`,
  pendingDetail: "Nothing changes until then.",
  undo: "Undo",
  historyTitle: "Charges",
  historyLine: (row) => `${row.planName} ${row.interval}, ${row.units} units, ${row.status}`,
  historyEmpty: "No charge yet",
  footnote: "Each unit shows its plan.",
  loading: "Loading the plan",
  error: "The plan could not be read",
  retry: "Try again",
  dialog: {
    title: "Change the plan",
    close: "Close",
    intervalLabel: "Period",
    intervals: { YEAR: "Yearly", MONTH: "Monthly" },
    optionsLabel: "Plan",
    currentMark: "current plan",
    alreadyCurrent: "That is already the plan.",
    terms: (target) =>
      target.kind === "FREE"
        ? { title: "Move to free?", body: ["Your data stays."], confirm: "Move to free" }
        : {
            title: `Move to ${target.plan} ${target.interval}?`,
            body: ["Nothing is charged today."],
            confirm: `Confirm ${target.interval}`,
          },
    back: "Back",
  },
  cardPanel: { title: "Card", close: "Close" },
};

export const account: BillingAccount = {
  plan: { id: "max", name: "Max", interval: "MONTH" },
  units: 12,
  unitPriceCents: 1000,
  totalCents: 12000,
  nextCharge: { date: new Date("2027-01-14T12:00:00Z"), amountCents: 12000 },
  payment: { method: "card", lastDigits: "4242" },
  scheduled: null,
  history: [
    {
      id: "c2",
      date: new Date("2026-12-14T12:00:00Z"),
      planName: "Max",
      interval: "MONTH",
      units: 12,
      status: "paid",
      amountCents: 12000,
    },
    {
      id: "c1",
      date: new Date("2026-11-14T12:00:00Z"),
      planName: "Max",
      interval: "MONTH",
      units: 1,
      status: "paid",
      amountCents: 1000,
    },
  ],
};

export const options: readonly PlanOption[] = [
  { kind: "PLAN", id: "max", name: "Max", priceLine: { MONTH: "$10 a month", YEAR: "$96 a year" } },
  { kind: "FREE", name: "Free", priceLine: "$0" },
];
