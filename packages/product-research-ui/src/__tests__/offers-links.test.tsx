// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { BestOfferCard } from '../best-offer-card';
import { OffersTable } from '../offers-table';
import { PT_BR_RESEARCH_MESSAGES } from '../pt-BR';
import { offer } from './fake-client';

/** A store opens in its own tab, told nothing about this one, by a link that reads as one. */
describe('the web offer links', () => {
  it('lists each store as an underlined link to its own tab', () => {
    render(<OffersTable messages={PT_BR_RESEARCH_MESSAGES} offers={[offer()]} />);
    const link = screen.getByTestId('offer-link-offer-1');
    expect(link.getAttribute('href')).toBe('https://store.example/coca');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
    const look = getComputedStyle(link);
    expect(look.textDecorationLine || look.textDecoration).toContain('underline');
  });

  it('opens the best offer the same way, as one link', () => {
    render(<BestOfferCard offer={offer()} quantity={12} messages={PT_BR_RESEARCH_MESSAGES} />);
    const link = screen.getByTestId('best-offer-open');
    expect(link.tagName).toBe('A');
    expect(link.querySelectorAll('button')).toHaveLength(0);
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
  });
});
