// @vitest-environment jsdom
import { UiProvider } from '@12-apps/ui/provider';
import { createUiTheme } from '@12-apps/ui/tokens';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { BestOfferCard } from '../best-offer-card';
import { BestPricesWidget } from '../best-prices-widget';
import { PT_BR_RESEARCH_MESSAGES } from '../pt-BR';
import { fakeClient, offer } from './fake-client';

/** The two cards take their corner from the host's theme: twice its base radius. */
describe.each([
  [0, '0px'],
  [10, '20px'],
])('the cards under a theme radius of %i', (md, corner) => {
  it('rounds both cards with the theme', async () => {
    const theme = createUiTheme();
    render(
      <UiProvider theme={{ ...theme, radius: { ...theme.radius, md } }}>
        <BestOfferCard offer={offer()} quantity={12} messages={PT_BR_RESEARCH_MESSAGES} />
        <BestPricesWidget client={fakeClient()} term="Coca-Cola" onOpenRequest={vi.fn()} onStartResearch={vi.fn()} messages={PT_BR_RESEARCH_MESSAGES} />
      </UiProvider>,
    );
    expect(getComputedStyle(await screen.findByTestId('best-prices-widget')).borderRadius).toBe(corner);
    expect(getComputedStyle(screen.getByTestId('best-offer-card')).borderRadius).toBe(corner);
  });
});
