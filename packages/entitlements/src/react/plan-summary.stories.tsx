/**
 * The account's plan summary (FUT-9236), explorable with NO host: a fake
 * `fetch` answers the plan read, so the real factory renders.
 *
 * Three tenants side by side in each locale: one that pays its own plan, one
 * on a plan with no price, and a network unit whose plan the network pays —
 * that one names the network in bold and shows no price of its own.
 */
import { useState, type JSX } from 'react';

import type { Meta, StoryObj } from '@storybook/react-vite';

import type { TenantPlanPayload } from '../plan-wire';
import type { EntitlementsWebCopy } from './copy';
import { createWebEntitlements } from './create-web-entitlements';
import { EN_US_ENTITLEMENTS_WEB_COPY } from './en-US';
import { PT_BR_ENTITLEMENTS_WEB_COPY } from './pt-BR';

const OWN: TenantPlanPayload = {
  planKey: 'basic',
  name: 'Basic',
  priceCents: 5900,
  price: 'R$ 59,00',
  comparison: [],
  features: [],
};

const UNPRICED: TenantPlanPayload = { ...OWN, price: null, priceCents: null };

const COVERED: TenantPlanPayload = {
  ...OWN,
  price: null,
  priceCents: null,
  coveredBy: { name: 'Rede Exemplo' },
};

function Demo({
  plan,
  copy = PT_BR_ENTITLEMENTS_WEB_COPY,
}: {
  plan: TenantPlanPayload;
  copy?: EntitlementsWebCopy;
}): JSX.Element {
  const [{ planSummary: Summary }] = useState(() =>
    createWebEntitlements({
      apiBase: '/story',
      fetchImpl: async (input) =>
        String(input).endsWith('/plan')
          ? Response.json({ data: { plan } })
          : Response.json({ data: { request: null } }),
      canRequestPlanChange: false,
      copy,
    }),
  );
  return <Summary />;
}

const meta: Meta = { title: 'Entitlements/PlanSummary' };
export default meta;

/** A tenant that pays its own plan: the price follows the name. */
export const OwnPlan: StoryObj = { render: () => <Demo plan={OWN} /> };

/** A plan with no price: the name alone. */
export const NoPrice: StoryObj = { render: () => <Demo plan={UNPRICED} /> };

/** A network unit: the network's name in bold, and no price. */
export const CoveredByNetwork: StoryObj = { render: () => <Demo plan={COVERED} /> };

/** The same unit from the en-US pack. */
export const CoveredByNetworkEnglish: StoryObj = {
  render: () => <Demo plan={COVERED} copy={EN_US_ENTITLEMENTS_WEB_COPY} />,
};
