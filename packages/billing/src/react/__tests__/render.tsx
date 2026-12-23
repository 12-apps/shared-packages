import { render } from "@testing-library/react";
import { vi } from "vitest";

import { PlanBillingScreen } from "../plan-billing-screen";
import type { BillingAccount, PlanBillingScreenProps, PlanBillingSlots } from "../types";
import { account, formatDate, formatMoney, options, words } from "./fixtures";

export const slots: PlanBillingSlots = {
  cardForm: ({ onSaved }) => (
    <button type="button" onClick={onSaved}>
      save card
    </button>
  ),
  chargeStatus: null,
  identityRow: null,
};

export const ready = (changes: Partial<BillingAccount> = {}): PlanBillingScreenProps["view"] => ({
  status: "ready",
  account: { ...account, ...changes },
  options,
});

export function renderScreen(props: Partial<PlanBillingScreenProps> = {}) {
  const all: PlanBillingScreenProps = {
    view: ready(),
    words,
    formatMoney,
    formatDate,
    slots,
    onScheduleChange: vi.fn(async () => undefined),
    onUndoChange: vi.fn(async () => undefined),
    onRetry: vi.fn(async () => undefined),
    ...props,
  };
  const view = render(<PlanBillingScreen {...all} />);
  return {
    ...view,
    props: all,
    update: (next: Partial<PlanBillingScreenProps>) => view.rerender(<PlanBillingScreen {...all} {...next} />),
  };
}

/** A promise the test settles itself, to hold a callback pending. */
export function deferred() {
  const settle: { resolve(): void; reject(reason: Error): void } = {
    resolve: () => undefined,
    reject: () => undefined,
  };
  const promise = new Promise<void>((resolve, reject) => {
    Object.assign(settle, { resolve, reject });
  });
  return Object.assign(settle, { promise });
}
