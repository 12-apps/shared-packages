import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { IntegrationDiagnosticsScreen } from '../diagnostics-screen';
import { PT_BR_INTEGRATION_DIAGNOSTICS_MESSAGES as PT } from '../pt-BR';
import { attempt, fakeClient, group, now } from './fake-client';

/** The detail on a phone, for a screen reader and for a reader with larger text. */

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

describe('reading the detail on a phone', () => {
  it('announces the refused notice on a phone without making it a stop', async () => {
    await openDetail();
    const notice = screen.getByTestId('integration-attempt-refused');
    await waitFor(() => expect(notice.getAttribute('tabindex')).toBe('-1'));
    expect(notice.getAttribute('role')).toBe('alert');
    expect(notice.getAttribute('aria-live')).toBe('polite');
  });

  it("lets a tab's label wrap on a phone when the text is large", async () => {
    await openDetail();
    for (const tab of screen.getAllByRole('tab')) {
      const label = screen.getByText(tab.textContent ?? '');
      expect(getComputedStyle(label).whiteSpace).not.toBe('nowrap');
      // React Native does not shrink a box unless told to: without this the label runs out of its tab.
      const holder = getComputedStyle(label.parentElement as HTMLElement);
      expect(holder.flexShrink).toBe('1');
      expect(holder.minWidth).toBe('0px');
    }
    expect(getComputedStyle(screen.getByText('24 h')).whiteSpace).toBe('nowrap');
  });

  it('gives a title its own width on a phone, so no word of it is split', async () => {
    await openDetail();
    for (const title of screen.getAllByRole('heading')) {
      // The button or the chip beside it moves under it when the two do not fit on one line.
      expect(getComputedStyle(title).flexBasis).toBe('auto');
      expect(getComputedStyle(title.parentElement as HTMLElement).flexWrap).toBe('wrap');
    }
    expect(screen.getAllByRole('heading').map((title) => title.textContent)).toEqual([PT.title, expect.stringContaining('charge.create')]);
  });

  it('moves a tab under the other on a phone, so no word of its label is split', async () => {
    await openDetail();
    expect(getComputedStyle(screen.getByRole('tablist')).flexWrap).toBe('wrap');
    for (const tab of screen.getAllByRole('tab')) expect(getComputedStyle(tab).flexGrow).toBe('1');
  });

  it("gives a list row's name and error their own width on a phone, so no word of it is split", async () => {
    const refused = group({ outcome: 'refused' });
    render(<IntegrationDiagnosticsScreen client={fakeClient({ failureSummary: () => Promise.resolve([refused]) })} messages={PT} now={now} layout="stacked" />);
    const row = within(await screen.findByTestId('integration-failure-group'));
    const beside = [
      [row.getByText(/charge\.create/), row.getByText(PT.failureCount(refused.count))],
      [row.getByText(PT.errorClass(refused.errorClass)), row.getByTestId('integration-failure-group-refused')],
    ] as const;
    for (const [words, chip] of beside) {
      const line = words.parentElement as HTMLElement;
      // The chip beside the words takes a line of its own when the two do not fit on one.
      expect(line.parentElement?.contains(chip)).toBe(true);
      expect(getComputedStyle(line).flexBasis).toBe('auto');
      expect(getComputedStyle(line.parentElement as HTMLElement).flexWrap).toBe('wrap');
    }
  });

  it('gives the time of a timeline row the room it needs, on one line', async () => {
    await openDetail();
    await act(async () => {
      fireEvent.click(screen.getByTestId('integration-tab-timeline'));
    });
    const row = await screen.findByTestId('integration-timeline-row');
    const time = within(row).getByText(PT.time(attempt().startedAt));
    expect(getComputedStyle(time).whiteSpace).toBe('nowrap');
    const box = getComputedStyle(time.parentElement as HTMLElement);
    expect(box.minWidth).toBe('64px');
    expect(box.width).not.toBe('64px');
  });

  it("gives a timeline row's name a floor, so the chip wraps beside large text", async () => {
    await openDetail();
    await act(async () => {
      fireEvent.click(screen.getByTestId('integration-tab-timeline'));
    });
    const row = await screen.findByTestId('integration-timeline-row');
    expect(getComputedStyle(row).flexWrap).toBe('wrap');
    const name = within(row).getByText(PT.time(attempt().startedAt)).parentElement?.nextElementSibling;
    expect(name?.textContent).toContain('charge.create');
    expect(getComputedStyle(name as HTMLElement).minWidth).toBe('55px');
  });
});
