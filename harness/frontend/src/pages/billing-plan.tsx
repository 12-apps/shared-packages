import { useState, type JSX } from 'react';

import { billingManifest } from '@12-apps/billing/manifest';
import { billingWebManifest } from '@12-apps/billing/manifest/web';
import type {
  BillingAccount,
  PlanBillingWords,
  PlanOption,
  PlanTarget,
  WebBilling,
  WebBillingConfig,
} from '@12-apps/billing/react';
import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';

import { webWiringHost } from '../wiring-web';

/**
 * `@12-apps/billing`: the plan-and-billing screen, adopted through the wiring
 * consumer's WEB half. The words, the formatters, the figures and what a change
 * does are this host's; the screen is the package's.
 */

const PERIOD = { MONTH: 'monthly', YEAR: 'yearly' } as const;
const money = (cents: number): string => `$${(cents / 100).toFixed(2)}`;
const day = (date: Date): string => date.toISOString().slice(0, 10);
const named = (target: PlanTarget): string =>
  target.kind === 'FREE' ? 'Free' : `Team, ${PERIOD[target.interval]}`;

const WORDS: PlanBillingWords = {
  planLine: (plan) => `${plan.name}, ${PERIOD[plan.interval]}`,
  perInterval: (interval) => (interval === 'MONTH' ? 'a month' : 'a year'),
  breakdown: (units, price) => `${units} seats × ${price}`,
  nextChargeTitle: (date) => `Next charge on ${date}`,
  nextChargeDetail: 'Every seat added by then counts.',
  noNextChargeTitle: 'No next charge',
  noNextChargeDetail: (date) => (date ? `The plan lasts until ${date}.` : 'Nothing to pay.'),
  paymentTitle: (payment) =>
    payment.method === 'card' ? `Card ending ${payment.lastDigits}` : 'Paid by transfer',
  paymentDetail: 'Paid by the organisation',
  changeCard: 'Replace card',
  changeRowTitle: 'Pay by the year',
  changeRowDetail: 'One charge a year',
  change: 'Change',
  changeFailed: 'The change was not marked. Try again.',
  pendingTitle: (target, date) => `Moves to ${named(target)} on ${date}`,
  pendingDetail: 'Nothing changes until then.',
  undo: 'Undo',
  historyTitle: 'Past charges',
  historyLine: (row) => `${row.planName}, ${row.units} seats, ${row.status}`,
  historyEmpty: 'No charges yet',
  footnote: 'Each member sees who looks after the plan.',
  loading: 'Loading the plan',
  error: 'The plan could not be loaded.',
  retry: 'Try again',
  dialog: {
    title: 'Change plan',
    close: 'Close',
    intervalLabel: 'Period',
    intervals: { YEAR: 'Yearly', MONTH: 'Monthly' },
    optionsLabel: 'Plan',
    currentMark: 'Current plan',
    alreadyCurrent: 'This is the current plan.',
    terms: (target) => ({
      title: `Move to ${named(target)}?`,
      body: ['Nothing is charged until the next charge.'],
      confirm: `Move to ${named(target)}`,
    }),
    back: 'Back',
  },
  cardPanel: { title: 'Replace card', close: 'Close' },
};

const OPTIONS: PlanOption[] = [
  {
    kind: 'PLAN',
    id: 'team',
    name: 'Team',
    priceLine: { MONTH: '$10.00 a month, each', YEAR: '$96.00 a year, each' },
  },
  { kind: 'FREE', name: 'Free', priceLine: '$0, the basics' },
];

const NEXT = new Date('2030-02-01T00:00:00Z');

const ACCOUNT: BillingAccount = {
  plan: { id: 'team', name: 'Team', interval: 'MONTH' },
  units: 4,
  unitPriceCents: 1000,
  totalCents: 4000,
  nextCharge: { date: NEXT, amountCents: 4000 },
  payment: { method: 'card', lastDigits: '1111' },
  scheduled: null,
  history: [
    {
      id: 'jan',
      date: new Date('2030-01-01T00:00:00Z'),
      planName: 'Team',
      interval: 'MONTH',
      units: 4,
      status: 'paid',
      amountCents: 4000,
    },
  ],
};

const { surface } = webWiringHost.adoptWeb({
  manifest: billingManifest,
  web: billingWebManifest,
  bindings: {
    surface: {
      config: { words: WORDS, formatMoney: money, formatDate: day } satisfies WebBillingConfig,
    },
  },
});

const { PlanScreen } = surface as WebBilling;

export function BillingPlanPage(): JSX.Element {
  const [account, setAccount] = useState(ACCOUNT);
  return (
    <Box data-testid="page-billing-plan">
      <PlanScreen
        view={{ status: 'ready', account, options: OPTIONS }}
        slots={{
          cardForm: ({ onSaved }) => (
            <Button onClick={onSaved}>Save the card</Button>
          ),
          chargeStatus: null,
          identityRow: null,
        }}
        onScheduleChange={async (target) => {
          setAccount((current) => ({ ...current, scheduled: { target, effectiveAt: NEXT } }));
        }}
        onUndoChange={async () => {
          setAccount((current) => ({ ...current, scheduled: null }));
        }}
        onRetry={async () => undefined}
      />
    </Box>
  );
}
