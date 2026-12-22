// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';

import type { MarketplaceFactsWire } from '../order-types';
import { host } from './harness';

const { facts: marketplaceFacts } = host().web.order;

/**
 * An iFood pedido's payment line (FUT-5803, ADOPTING §13.4 step 3): "Pago no
 * iFood" with every method iFood stated and the card's brand. Nothing is ever
 * a door collection: the owner ruled (2026-12-03, FUT-6102) that no iFood
 * order is collected by the store's motoboy, so a cash method reads only
 * 'Dinheiro', never 'troco para'.
 */

const IFOOD = { provider: 'IFOOD', name: 'iFood' } as MarketplaceFactsWire;

const method = (overrides: Record<string, unknown>) => ({ method: 'CREDIT', prepaid: true, valueCents: 7400, cardBrand: null, changeForCents: null, ...overrides });

const paid = (methods: Record<string, unknown>[], prepaidCents = 7400, pendingCents = 0) =>
  marketplaceFacts({ method: 'MARKETPLACE', marketplace: IFOOD, marketplacePayment: { prepaidCents, pendingCents, methods } }).marketplacePaidLabel;

describe("marketplaceFacts' payment line", () => {
  it('says an online card was paid on iFood, with its method and brand (P1)', () => {
    expect(paid([method({ cardBrand: 'VISA' })])).toBe('Pago no iFood · Cartão de crédito · Visa');
  });

  it('names cash iFood stated as paid at the door, with no change and nothing to collect (P2)', () => {
    const label = paid([method({ method: 'CASH', prepaid: false, changeForCents: 10000 })], 0, 7400);

    expect(label).toBe('Pago no iFood · Dinheiro');
    expect(label).not.toContain('troco');
  });

  it('names every method, a card at the door with its brand and one iFood has no word for left unnamed (P3)', () => {
    expect(paid([method({ method: 'DEBIT', prepaid: false, valueCents: 6400, cardBrand: 'MASTERCARD' }), method({ method: 'OTHER', valueCents: 1000 })], 1000, 6400)).toBe(
      'Pago no iFood · Cartão de débito · Mastercard',
    );
    expect(paid([method({ method: 'DIGITAL_WALLET' })])).toBe('Pago no iFood');
  });

  it.each([['-'], ['_'], [' - _ ']])('ends at the method when the brand is only separators: %j', (cardBrand) => {
    expect(paid([method({ cardBrand })])).toBe('Pago no iFood · Cartão de crédito');
  });

  it('draws no door line at all', () => {
    expect(marketplaceFacts({ method: 'MARKETPLACE', marketplace: IFOOD, marketplacePayment: { prepaidCents: 0, pendingCents: 7400, methods: [method({ method: 'CASH', prepaid: false })] } })).not.toHaveProperty('marketplaceDoorLine');
  });

  it('says nothing new for a pedido with no stated payment, another method, or an older server', () => {
    expect(marketplaceFacts({ method: 'MARKETPLACE', marketplace: IFOOD }).marketplacePaidLabel).toBeNull();
    expect(marketplaceFacts({ method: 'PIX', marketplace: null, marketplacePayment: { prepaidCents: 1, pendingCents: 0, methods: [] } }).marketplacePaidLabel).toBeNull();
    expect(marketplaceFacts({ method: 'MARKETPLACE', marketplacePayment: { prepaidCents: 7400, pendingCents: 0, methods: [method({})] } }).marketplacePaidLabel).toBeNull();
  });

  it('never says an order paid another way was paid on the marketplace', () => {
    expect(marketplaceFacts({ method: 'PIX', marketplace: IFOOD, marketplacePayment: { prepaidCents: 7400, pendingCents: 0, methods: [method({})] } }).marketplacePaidLabel).toBeNull();
  });

  it.each([
    ['VISA', 'Visa'],
    ['MASTERCARD', 'Mastercard'],
    ['AMERICAN_EXPRESS', 'American Express'],
    ['ELO', 'Elo'],
    ['HIPERCARD', 'Hipercard'],
    ['DINERS_CLUB', 'Diners Club'],
    ['VERDE_CARD', 'Verde Card'],
  ])("spells iFood's brand %s as %s", (code, name) => {
    const facts = marketplaceFacts({
      method: 'MARKETPLACE',
      marketplace: IFOOD,
      marketplacePayment: { prepaidCents: 7400, pendingCents: 0, methods: [method({ cardBrand: code })] },
    });

    expect(facts.marketplacePaidLabel).toBe(`Pago no iFood · Cartão de crédito · ${name}`);
  });

  it("carries the phone's localizer", () => {
    expect(marketplaceFacts({ buyerPhoneLocalizer: '87654321' }).buyerPhoneLocalizer).toBe('87654321');
    expect(marketplaceFacts({}).buyerPhoneLocalizer).toBeNull();
  });
});
