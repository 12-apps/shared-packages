// @vitest-environment jsdom
/**
 * The line under the plan heading (FUT-9236): what this tenant is on, priced —
 * or, when a network plan covers it, whose plan it is, with no price. A
 * covered unit pays nothing of its own, so a price beside the network's name
 * would read as a second bill.
 *
 * The sentence is copy around two markup slots, so what is worth pinning is
 * each pack's wording, the bold covering name, and that a host whose copy has
 * no lead draws exactly the line it drew before the field existed.
 */
import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { TenantPlanPayload } from '../../plan-wire';
import type { EntitlementsWebCopy } from '../copy';
import { createWebEntitlements } from '../create-web-entitlements';
import { EN_US_ENTITLEMENTS_WEB_COPY } from '../en-US';
import { PT_BR_ENTITLEMENTS_WEB_COPY } from '../pt-BR';

function payload(over: Partial<TenantPlanPayload> = {}): TenantPlanPayload {
  return {
    planKey: 'basic',
    name: 'Basic',
    priceCents: 5900,
    price: 'R$ 59,00',
    comparison: [],
    features: [],
    ...over,
  };
}

function surfaces(plan: TenantPlanPayload, copy: EntitlementsWebCopy = PT_BR_ENTITLEMENTS_WEB_COPY) {
  const fetchImpl: typeof fetch = async (input) => {
    if (String(input).endsWith('/plan')) return Response.json({ data: { plan } });
    return Response.json({ data: { request: null } });
  };
  return createWebEntitlements({
    apiBase: '/api/admin/acme',
    fetchImpl,
    canRequestPlanChange: true,
    copy,
  });
}

function summary(plan: TenantPlanPayload, copy?: EntitlementsWebCopy) {
  return surfaces(plan, copy).planSummary;
}

/** The rendered line, read as one sentence and as markup. */
async function line(plan: TenantPlanPayload, copy?: EntitlementsWebCopy) {
  const Summary = summary(plan, copy);
  const view = render(<Summary />);
  await waitFor(() => expect(screen.getByTestId('plan-name')).toBeDefined());
  const el = screen.getByTestId('plan-name').parentElement;
  if (el === null) throw new Error('the plan name has no line');
  const out = { text: el.textContent, html: el.innerHTML };
  view.unmount();
  return out;
}

/**
 * The covering name sits inside the line: same size and ink as the sentence
 * around it, only bolder. `Text` draws its own size and colour rather than
 * inheriting, so the tag alone proves nothing about how it reads.
 */
function expectDrawnInLine(covering: HTMLElement) {
  const lineEl = screen.getByTestId('plan-name').parentElement;
  if (lineEl === null) throw new Error('the plan name has no line');
  const line = getComputedStyle(lineEl);
  const name = getComputedStyle(covering);
  expect(name.fontSize).toBe(line.fontSize);
  expect(name.color).toBe(line.color);
  expect(name.fontWeight).toBe('700');
}

const COVERED = { coveredBy: { name: 'Rede Exemplo' }, price: null, priceCents: null } as const;

describe('the copy packs', () => {
  it('price a tenant that pays its own plan, as before', () => {
    for (const copy of [PT_BR_ENTITLEMENTS_WEB_COPY, EN_US_ENTITLEMENTS_WEB_COPY]) {
      expect(copy.planPage.currentPlanDetail({ price: 'R$ 59,00', coveredBy: null })).toBe(
        ' · R$ 59,00.',
      );
      expect(copy.planPage.currentPlanDetail({ price: null, coveredBy: null })).toBe('.');
    }
  });

  it('never price a covered tenant, even when a price reaches the copy', () => {
    for (const copy of [PT_BR_ENTITLEMENTS_WEB_COPY, EN_US_ENTITLEMENTS_WEB_COPY]) {
      expect(
        copy.planPage.currentPlanDetail({ price: 'R$ 59,00', coveredBy: { name: 'Rede' } }),
      ).toBe('.');
    }
  });

  it('word the lead in each locale', () => {
    expect(PT_BR_ENTITLEMENTS_WEB_COPY.planPage.currentPlanCoveredLead).toBe(
      ', incluído no plano da rede ',
    );
    expect(EN_US_ENTITLEMENTS_WEB_COPY.planPage.currentPlanCoveredLead).toBe(
      ', included in the network plan of ',
    );
  });
});

describe('the plan line', () => {
  it('names the covering network in bold, with no price', async () => {
    const out = await line(payload(COVERED));
    expect(out.text).toBe('Seu plano hoje é Basic, incluído no plano da rede Rede Exemplo.');
    expect(out.html).toMatch(/<strong [^>]*data-testid="plan-covered-by">Rede Exemplo<\/strong>/);
    expect(out.text).not.toContain('R$');
  });

  it('drops the price even when the wire carries one beside the covering name', async () => {
    const out = await line(payload({ coveredBy: { name: 'Rede Exemplo' } }));
    expect(out.text).toBe('Seu plano hoje é Basic, incluído no plano da rede Rede Exemplo.');
  });

  it('reads in English from the en-US pack', async () => {
    const out = await line(payload(COVERED), EN_US_ENTITLEMENTS_WEB_COPY);
    expect(out.text).toBe('Your plan today is Basic, included in the network plan of Rede Exemplo.');
  });

  it('reads a tenant that pays its own plan exactly as before', async () => {
    const out = await line(payload());
    expect(out.text).toBe('Seu plano hoje é Basic · R$ 59,00.');
    expect(out.html).not.toContain('plan-covered-by');
    // A wire that says "covered by nobody" is the same tenant.
    expect((await line(payload({ coveredBy: null }))).html).toBe(out.html);
  });

  it('draws a host copy with no lead byte for byte as before, covered or not', async () => {
    // A host pack written before the lead existed: the field is simply absent.
    const oldPage = { ...PT_BR_ENTITLEMENTS_WEB_COPY.planPage };
    delete oldPage.currentPlanCoveredLead;
    const old: EntitlementsWebCopy = { ...PT_BR_ENTITLEMENTS_WEB_COPY, planPage: oldPage };
    const unpriced = payload({ price: null, priceCents: null });
    const before = await line(unpriced, old);
    const covered = await line(payload(COVERED), old);
    expect(covered.html).toBe(before.html);
    expect(covered.text).toBe('Seu plano hoje é Basic.');
  });
});

describe('the covering name on the summary', () => {
  it('reads in the line\'s size and ink, in bold', async () => {
    const Summary = summary(payload(COVERED));
    render(<Summary />);
    await waitFor(() => expect(screen.getByTestId('plan-covered-by')).toBeDefined());
    expectDrawnInLine(screen.getByTestId('plan-covered-by'));
  });
});

describe('the one-screen plan page', () => {
  it('names the covering network in bold, with no price', async () => {
    const { page: Page } = surfaces(payload(COVERED));
    render(<Page />);
    await waitFor(() => expect(screen.getByTestId('plan-covered-by')).toBeDefined());
    const name = screen.getByTestId('plan-name');
    const covering = screen.getByTestId('plan-covered-by');
    expect(name.parentElement?.textContent).toBe(
      'Seu plano hoje é Basic, incluído no plano da rede Rede Exemplo.',
    );
    expect(name.tagName).toBe('STRONG');
    expect(covering.tagName).toBe('STRONG');
    expect(covering.textContent).toBe('Rede Exemplo');
    expectDrawnInLine(covering);
    expect(name.parentElement?.textContent).not.toContain('R$');
  });
});
