import { expect, test } from '@playwright/test';

import {
  chooseCard,
  DECLINE_PAN,
  fillCard,
  openCase,
  openPage,
  payCard,
  reachPayment,
} from './helpers/checkout';

/**
 * The four ways a card charge ends, and why each gets a different screen
 * (FUT-743).
 *
 * They are not shades of "it failed". The shipped failure pipeline puts them in
 * a fixed order because each wrong answer causes a different harm, and every
 * one of them below is raised by that pipeline against a provider scripted to
 * fail that way — never by a page rendering an alert from local state.
 */

test('an issuer decline says nothing was charged, and offers the retry', async ({ page }) => {
  await openPage(page, 'payments-checkout-failures');
  await openCase(page, 'declined');
  await reachPayment(page);
  await chooseCard(page);

  await fillCard(page, DECLINE_PAN);
  await payCard(page);

  // FUT-4401: the refusal is said BESIDE the card form, which stays on screen
  // with what was typed — no status screen swapped in for it.
  await expect(page.getByTestId('card-error')).toBeVisible();
  await expect(page.getByTestId('card-number')).toBeVisible();
  await expect(page.getByTestId('payment-failed')).toHaveCount(0);
  // A decline is recoverable by the buyer, so the retry is the whole point:
  // the pay button is live again at once.
  await expect(page.getByTestId('list-pay')).toBeEnabled();
});

test('an UNRESOLVED charge removes the pay bar and offers no retry anywhere', async ({ page }) => {
  await openPage(page, 'payments-checkout-failures');
  await openCase(page, 'unresolved');
  await reachPayment(page);
  await chooseCard(page);

  await fillCard(page);
  await payCard(page);

  // Warning tone, not danger: some provider may be holding the buyer's money,
  // and heading it "não foi possível pagar" above a body that says "não pague
  // de novo" pushes them toward exactly the second payment it forbids.
  await expect(page.getByTestId('card-unresolved')).toBeVisible();

  // REMOVED, not disabled. A live "Pagar R$ …" under that message is what a
  // thumb reaches for, and a disabled one becomes live again on any re-render.
  await expect(page.getByTestId('list-pay')).toHaveCount(0);
  await expect(page.getByTestId('list-charge-bar')).toHaveCount(0);
  await expect(page.getByTestId('payment-retry')).toHaveCount(0);
  await expect(page.getByTestId('checkout-retry-payment')).toHaveCount(0);
});

test('an exhausted chain is worded by METHOD and leaves PIX on the table', async ({ page }) => {
  await openPage(page, 'payments-checkout-failures');
  await openCase(page, 'unavailable');
  await reachPayment(page);

  await chooseCard(page);
  await fillCard(page);
  await payCard(page);

  // 502, and nothing about the buyer's data was wrong — so the sentence names
  // the method that failed and points at the one that still works.
  await expect(page.getByTestId('card-error')).toContainText('cartão');
  await expect(page.getByTestId('card-error')).toContainText('PIX');
  // …and the PIX row really is still there to take.
  await expect(page.getByTestId('list-option-PIX')).toBeVisible();
  // The pay bar survives: this failure IS retryable, unlike the one above.
  await expect(page.getByTestId('list-pay')).toBeEnabled();
});

test('a charge with no CPF is refused by name, and the list never lets one through', async ({ page }) => {
  await openPage(page, 'payments-checkout-buyer-fields');
  await openCase(page, 'server-refusal');

  await page.getByTestId('charge-without-cpf').click();

  // The refusal is the mount's own, off the wire — 400 before anything is sent
  // anywhere, naming the field rather than blaming the provider.
  await expect(page.getByTestId('refusal-code')).toHaveText('MISSING_BUYER_FIELD');
  await expect(page.getByTestId('refusal-field')).toHaveText('cpf');

  // And the checkout in front of that guard asks the CPF in the bar once the
  // card is chosen (FUT-7528) and holds the bar until it is there (FUT-4028):
  // the buyer cannot send the charge the server would refuse.
  await openCase(page, 'taxid-required');
  await page.getByTestId('list-option-CARD-radio').check();
  await expect(page.getByTestId('list-bar-cpf').getByTestId('list-buyer-taxId')).toBeVisible();
  await expect(page.getByTestId('list-pay')).toBeDisabled();
  await expect(page.getByTestId('wire-paths')).not.toContainText('POST');
});
