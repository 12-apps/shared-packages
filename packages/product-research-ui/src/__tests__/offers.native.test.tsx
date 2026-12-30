import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Linking } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { BestOfferCard } from '../best-offer-card';
import { CaveatChip } from '../caveat-chip';
import { OffersTable } from '../offers-table';
import { PT_BR_RESEARCH_MESSAGES } from '../pt-BR';
import { offer } from './fake-client';
import { NativeScreen } from './native-screen';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const URL_OF_STORE = 'https://store.example/coca';

/** The offers through the native renderer: a store opens outside the app, a caveat opens on a tap. */
describe('the native offers', () => {
  it("opens the best offer's store in the phone's browser", () => {
    const open = vi.spyOn(Linking, 'openURL').mockResolvedValue(true);
    render(
      <NativeScreen>
        <BestOfferCard offer={offer()} quantity={12} messages={PT_BR_RESEARCH_MESSAGES} />
      </NativeScreen>,
    );
    expect(screen.getByTestId('best-offer-total').textContent).toContain('R$ 85,80');
    fireEvent.click(screen.getByTestId('best-offer-open'));
    expect(open.mock.calls.map(([url]) => url)).toEqual([URL_OF_STORE]);
  });

  it("opens a listed offer's store from its row", () => {
    const open = vi.spyOn(Linking, 'openURL').mockResolvedValue(true);
    render(
      <NativeScreen>
        <OffersTable offers={[offer()]} messages={PT_BR_RESEARCH_MESSAGES} />
      </NativeScreen>,
    );
    const link = screen.getByTestId('offer-link-offer-1');
    // One short word: the room for a finger is above and below its line, 40 in all.
    const { paddingTop, lineHeight, paddingBottom } = link.style;
    expect([paddingTop, lineHeight, paddingBottom].reduce((sum, px) => sum + Number.parseFloat(px), 0)).toBeCloseTo(40);
    fireEvent.click(link);
    expect(open.mock.calls.map(([url]) => url)).toEqual([URL_OF_STORE]);
  });

  it('explains the unit price of a pack on a tap, and has nothing to add for a single unit', () => {
    const single = offer({ id: 'single', packQuantity: 1, priceCents: 429, unitPriceCents: 429, totalCents: 5148 });
    render(
      <NativeScreen>
        <OffersTable offers={[offer(), single]} messages={PT_BR_RESEARCH_MESSAGES} />
      </NativeScreen>,
    );
    fireEvent.click(screen.getByText('R$ 4,29'));
    expect(screen.queryAllByRole('tooltip', { hidden: true })).toHaveLength(0);
    fireEvent.click(screen.getByText('R$ 3,58'));
    expect(screen.getByRole('tooltip', { hidden: true }).textContent).toBe('R$ 42,90 ÷ 12 un = R$ 3,58');
  });

  it('gives each caveat chip its whole width with the text at twice its size', () => {
    const caveated = offer({ outsideDeliveryArea: true, suspectUnitPrice: true, shippingCents: null });
    render(
      <NativeScreen>
        <OffersTable offers={[caveated]} messages={PT_BR_RESEARCH_MESSAGES} />
      </NativeScreen>,
    );
    // What the chip and the cell's padding take, measured in a drawn build with the text doubled.
    const needs = {
      'offer-outside-area-offer-1': 341,
      'offer-suspect-unit-offer-1': 331,
      'offer-shipping-unknown-offer-1': 296,
    };
    for (const [chip, need] of Object.entries(needs)) {
      const cell = screen.getAllByRole('gridcell').filter((one) => one.contains(screen.getByTestId(chip)));
      expect(cell).toHaveLength(1);
      expect(Number.parseFloat(cell[0]?.style.width ?? '')).toBeGreaterThanOrEqual(need);
    }
  });

  it('gives each column the room of its header with the text at twice its size', () => {
    render(
      <NativeScreen>
        <OffersTable offers={[offer()]} messages={PT_BR_RESEARCH_MESSAGES} />
      </NativeScreen>,
    );
    // What the word, the cell's padding and the sort icon take, measured in a drawn build with the text doubled.
    const needs = { rank: 73, supplier: 200, source: 126, title: 154, pack: 95, unit: 107, total: 93, availability: 224, relevance: 167, link: 84 };
    const headers = screen.getAllByRole('columnheader');
    expect(headers).toHaveLength(Object.keys(needs).length);
    const cut = Object.entries(needs).filter(
      ([, need], at) => !(Number.parseFloat(headers[at]?.style.width ?? '') >= need),
    );
    expect(cut).toEqual([]);
  });

  it('says there is nothing to list', () => {
    render(<OffersTable offers={[]} messages={PT_BR_RESEARCH_MESSAGES} />);
    expect(screen.getByTestId('offers-empty').textContent).toContain(PT_BR_RESEARCH_MESSAGES.offersEmptyTitle);
  });

  it('shows the caveat of a chip on a tap, with one stop for it', () => {
    render(
      <NativeScreen>
        <CaveatChip label="outra região" hint="A loja não entrega neste CEP" dataTestId="caveat" />
      </NativeScreen>,
    );
    // A finger lands on the word, and the chip takes the touch over itself.
    const chip = screen.getByText('outra região');
    // The trigger's hint says the caveat: the words beside the label would say it twice.
    expect(screen.getByTestId('caveat').textContent).toBe('outra região');
    expect(screen.queryAllByRole('tooltip', { hidden: true })).toHaveLength(0);
    fireEvent.click(chip);
    expect(screen.getByRole('tooltip', { hidden: true }).textContent).toBe('A loja não entrega neste CEP');
  });
});
