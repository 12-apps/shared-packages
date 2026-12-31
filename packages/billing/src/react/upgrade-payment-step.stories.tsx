/**
 * The upgrade's payment step (FUT-9463), explorable with NO host: each stage on
 * invented words. Typed without Storybook's own types, which this package does
 * not depend on: a story is a title and a render.
 */
import type { JSX } from "react";

import { upgradeWords } from "./__tests__/upgrade-words";
import type { UpgradePaymentStage } from "./types";
import { UpgradePaymentStep } from "./upgrade-payment-step";

interface Story {
  render(): JSX.Element;
}

export default { title: "Billing/UpgradePaymentStep" };

function Demo({ stage }: { stage: UpgradePaymentStage }) {
  return <UpgradePaymentStep stage={stage} words={upgradeWords} cardForm={() => null} onAskAgain={() => undefined} onClose={() => undefined} />;
}

/** The Pix to pay: the QR, the amount, until when, and the code to copy. */
export const Pix: Story = { render: () => <Demo stage={{ stage: "pix", qrText: "00020126580014br.gov.bcb.pix0136example" }} /> };

/** The Pix is being opened. */
export const PixOpening: Story = { render: () => <Demo stage={{ stage: "pix-opening" }} /> };

/** The card is being charged. */
export const CardRunning: Story = { render: () => <Demo stage={{ stage: "card-running" }} /> };

/** Paid, with the next charge. */
export const Paid: Story = { render: () => <Demo stage={{ stage: "ok" }} /> };

/** The card declined: try again and change card as the pair, dismiss under them (ADR 0049, 0147). */
export const Declined: Story = { render: () => <Demo stage={{ stage: "declined" }} /> };

/** The Pix expired: a new Pix, dismiss under it. */
export const Expired: Story = { render: () => <Demo stage={{ stage: "expired" }} /> };
