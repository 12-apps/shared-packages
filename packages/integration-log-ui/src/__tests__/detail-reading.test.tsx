// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { IntegrationDiagnosticsScreen } from '../diagnostics-screen';
import { PT_BR_INTEGRATION_DIAGNOSTICS_MESSAGES as PT } from '../pt-BR';
import { attempt, fakeClient, group, now } from './fake-client';

/** The detail for a reader who tabs through it, or who reads with larger text. */

afterEach(cleanup);

/** Opens the detail of a refused inbound delivery, the one attempt that carries a notice. */
async function openDetail(): Promise<void> {
  const refused = attempt({ direction: 'inbound', outcome: 'refused' });
  const client = fakeClient({
    failureSummary: () => Promise.resolve([group()]),
    list: () => Promise.resolve({ items: [refused], nextCursor: null }),
    timeline: () =>
      Promise.resolve({ correlation: { kind: 'order', value: '1841' }, attempts: [refused], truncated: false, nextCursor: null }),
  });
  render(<IntegrationDiagnosticsScreen client={client} messages={PT} now={now} layout="stacked" />);
  fireEvent.click(await screen.findByTestId('integration-failure-group'));
  await screen.findByTestId('integration-attempt');
}

describe('reading the detail', () => {
  it('announces the refused notice without making it a stop of the Tab key', async () => {
    await openDetail();
    const notice = screen.getByTestId('integration-attempt-refused');
    await waitFor(() => expect(notice.getAttribute('tabindex')).toBe('-1'));
    expect(notice.getAttribute('role')).toBe('alert');
    expect(notice.getAttribute('aria-live')).toBe('polite');
  });

  it("lets a tab's label wrap when the text is large", async () => {
    await openDetail();
    for (const tab of screen.getAllByRole('tab')) {
      expect(getComputedStyle(screen.getByText(tab.textContent ?? '')).whiteSpace).not.toBe('nowrap');
    }
    expect(getComputedStyle(screen.getByText('24 h')).whiteSpace).toBe('nowrap');
    // A browser wraps the label between words, so the tabs keep one row.
    expect(getComputedStyle(screen.getByRole('tablist')).flexWrap).not.toBe('wrap');
  });

  it("gives a timeline row's name a floor, so the chip wraps beside large text", async () => {
    await openDetail();
    fireEvent.click(screen.getByTestId('integration-tab-timeline'));
    const row = await screen.findByTestId('integration-timeline-row');
    expect(getComputedStyle(row).flexWrap).toBe('wrap');
    const name = within(row).getByText(PT.time(attempt().startedAt)).parentElement?.nextElementSibling;
    expect(name?.textContent).toContain('charge.create');
    // Follows the reader's root font size: 55px at 16px text, 82px at 24px.
    expect(getComputedStyle(name as HTMLElement).minWidth).toBe('3.4375rem');
  });

  it('keeps a title on the row of the button or chip beside it', async () => {
    await openDetail();
    for (const title of screen.getAllByRole('heading')) expect(getComputedStyle(title).flexBasis).toBe('0rem');
  });
});
