import type { ReactNode } from "react";

import type { PlanTarget, ScheduledChange } from "../next-charge";
import type { BillingInterval } from "../periods";

/** The paid plan the account is on. The name is read from the plan, never written here. */
export interface PlanSummary {
  /** The host's own plan key. Opaque to the package. */
  id: string;
  name: string;
  interval: BillingInterval;
}

export type PaymentSummary = { method: "card"; lastDigits: string } | { method: "pix" };

export interface HistoryRow {
  id: string;
  date: Date;
  planName: string;
  interval: BillingInterval;
  /** How many units THAT charge covered, as stored with it. */
  units: number;
  /** The host's own status key; `words.historyLine` turns it into words. */
  status: string;
  amountCents: number;
  /** The row's status as a chip at its right, for a row whose status is the news (an upgrade waiting for its payment). */
  badge?: HistoryBadge;
  /** One thing to do about the row (pay it), as a button; it drops under the row when the row has no room for it. */
  action?: HistoryAction;
}

/** A row's status chip. Red is never a badge's tone: a lapsed charge is neutral (ADR 0175). */
export interface HistoryBadge {
  label: string;
  tone: "info" | "success" | "neutral";
}

export interface HistoryAction {
  label: string;
  onAction(): void;
}

/** Everything the screen shows. Every figure arrives computed; nothing is derived here. */
export interface BillingAccount {
  plan: PlanSummary;
  units: number;
  unitPriceCents: number;
  totalCents: number;
  /** `null` when nothing will be charged, as after a change to free. */
  nextCharge: { date: Date; amountCents: number } | null;
  payment: PaymentSummary;
  scheduled: ScheduledChange | null;
  /** Newest first: the screen keeps the order given. */
  history: readonly HistoryRow[];
}

/**
 * One choice of the change dialog, shown in the order given. The plan the account
 * is on is preselected and marked only when its `id` is among them.
 */
export type PlanOption =
  | { kind: "PLAN"; id: string; name: string; priceLine: Record<BillingInterval, string> }
  | { kind: "FREE"; name: string; priceLine: string };

/** One line of a change's terms: a label, its figure, and a line under the figure when the host has one. */
export interface ChangeFact {
  label: string;
  value: string;
  detail?: string;
}

/** A warning over a change's terms, with the one way out the host offers, if any. */
export interface ChangeAlert {
  text: string;
  action?: { label: string; onAction(): void };
}

export interface ChangeTerms {
  title: string;
  body: readonly string[];
  /** The button of the change; null draws none, for a change the host knows it cannot make. */
  confirm: string | null;
  /**
   * The button is drawn but cannot be pressed: the change is offered, but not
   * now (its figures are still being read, or the host refused them).
   */
  confirmDisabled?: boolean;
  /** Label and figure lines, under the body, in the order given. */
  facts?: readonly ChangeFact[];
  /** Small print under the facts. */
  note?: string;
  /** A warning drawn above the facts. */
  alert?: ChangeAlert;
  /** The figures are still being read: placeholder lines stand where the facts go, and the button cannot be pressed. */
  loading?: boolean;
}

/** Every word on the screen. Functions receive figures already formatted. */
export interface PlanBillingWords {
  planLine(plan: PlanSummary): string;
  perInterval(interval: BillingInterval): string;
  breakdown(units: number, unitPrice: string): string;
  nextChargeTitle(date: string): string;
  nextChargeDetail: string;
  /** The next-charge row when nothing will be charged; `date` is the pending change's, if any. */
  noNextChargeTitle: string;
  noNextChargeDetail(date: string | null): string;
  paymentTitle(payment: PaymentSummary): string;
  paymentDetail: string;
  changeCard: string;
  /**
   * The Pix row's add-card action, worded by the host: it opens the same card
   * panel "change card" opens. Left out, an account paid by Pix is offered no
   * card from the row (a change to the month still asks for one first).
   */
  addCard?: string;
  changeRowTitle: string;
  changeRowDetail: string;
  change: string;
  /** Under the change row, when a change marked after saving a card was rejected. */
  changeFailed: string;
  pendingTitle(target: PlanTarget, date: string): string;
  pendingDetail: string;
  undo: string;
  historyTitle: string;
  historyLine(row: HistoryRow): string;
  historyEmpty: string;
  footnote: string;
  loading: string;
  error: string;
  retry: string;
  dialog: {
    title: string;
    close: string;
    intervalLabel: string;
    intervals: Record<BillingInterval, string>;
    optionsLabel: string;
    /** Appended to the price line of the plan the account is on, on the period it pays. */
    currentMark: string;
    alreadyCurrent: string;
    terms(target: PlanTarget): ChangeTerms;
    back: string;
  };
  cardPanel: { title: string; close: string };
}

/** What the card form is told: call `onSaved` once the card is stored. */
export interface CardFormControls {
  onSaved(): void;
  onCancel(): void;
}

export interface PlanBillingSlots {
  /** The host's card form, shown in a side panel. */
  cardForm(controls: CardFormControls): ReactNode;
  /** The host's refused, past-due or waiting-for-payment block; `null` when there is none. */
  chargeStatus: ReactNode;
  /** The host's billing-identity row of the first card; `null` when there is none. */
  identityRow: ReactNode;
  /** A line of the host's inside the plan card, under the plan (a change waiting for its payment); absent or `null` for none. */
  planNotice?: ReactNode;
}

export type PlanBillingView =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; account: BillingAccount; options: readonly PlanOption[] };

export interface PlanBillingScreenProps {
  view: PlanBillingView;
  words: PlanBillingWords;
  formatMoney(cents: number): string;
  formatDate(date: Date): string;
  slots: PlanBillingSlots;
  /** A rejection leaves the screen as it was; telling the person is the host's. */
  onScheduleChange(target: PlanTarget): Promise<void>;
  onUndoChange(): Promise<void>;
  onRetry(): Promise<void>;
}
