// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';

import type { MarketplaceFactsWire } from '../order-types';
import { host } from './harness';

const { cancelBusy, cancelLabel: marketplaceCancelLabel, whileCancels: whileMarketplaceCancels } = host().web.order;

/**
 * Request first (FUT-4758): while the store's cancel waits on iFood, and after
 * it failed there, the bar's Concluir leaves the primary slot, and a waiting
 * Cancelar keeps its label. The next step's own words are the host's, and so
 * are their cases.
 */
function marketplace(overrides: Partial<MarketplaceFactsWire> = {}): MarketplaceFactsWire {
  return {
    provider: 'IFOOD',
    name: 'iFood',
    status: 'ACCEPTED',
    cancellation: null,
    cancellationReasonCode: null,
    cancellationFailure: null,
    confirmFailed: false,
    code: '7020',
    appUrl: 'https://portal.ifood.com.br/',
    reasons: [],
    suggestedReason: null,
    ...overrides,
  };
}

const SPLIT = { lead: { label: 'Concluir' }, cancel: { label: 'Cancelar pedido' }, overflow: [] as { label: string }[] };

describe("the bar while the store's cancel is asked of iFood", () => {
  it("moves Concluir to the ⋮ and labels the waiting Cancelar 'Cancelando…', disabled but not a blank spinner", () => {
    const detail = { fulfillmentStatus: 'PENDING', marketplace: marketplace({ cancellation: 'PENDING' }) };

    const split = whileMarketplaceCancels(detail, SPLIT);

    expect(split.lead).toBeUndefined();
    expect(split.overflow.map((move) => move.label)).toEqual(['Concluir']);
    expect(split.cancel?.label).toBe('Cancelando…');
    expect(cancelBusy(detail, false, true)).toEqual({ busy: true, spins: false });
  });

  it("after a failure puts Concluir and asking iFood again in the ⋮: the step's two acts are the screen's two", () => {
    const split = whileMarketplaceCancels({ fulfillmentStatus: 'PENDING', marketplace: marketplace({ cancellation: 'FAILED' }) }, SPLIT);

    expect(split.lead).toBeUndefined();
    expect(split.cancel).toBeUndefined();
    expect(split.overflow.map((move) => move.label)).toEqual(['Concluir', 'Cancelar pedido']);
  });

  it("leaves every other pedido's bar as it was", () => {
    expect(whileMarketplaceCancels({ fulfillmentStatus: 'PENDING', marketplace: null }, SPLIT)).toBe(SPLIT);
  });
});

describe('a Pedidos list row', () => {
  it("reads 'Cancelando no iFood…' while it waits and 'Cancelar no iFood' after a failure", () => {
    expect(marketplaceCancelLabel({ state: 'WAITING', name: 'iFood' })).toBe('Cancelando no iFood…');
    expect(marketplaceCancelLabel({ state: 'FAILED', name: 'iFood' })).toBe('Cancelar no iFood');
    expect(marketplaceCancelLabel(null)).toBeNull();
  });
});
