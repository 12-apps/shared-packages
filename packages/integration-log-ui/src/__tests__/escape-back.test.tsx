// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { IntegrationDiagnosticsScreen } from '../diagnostics-screen';
import { PT_BR_INTEGRATION_DIAGNOSTICS_MESSAGES as PT } from '../pt-BR';
import { attempt, fakeClient, group, now } from './fake-client';

afterEach(cleanup);

/** The detail open over the list, and its way back. */
async function openDetail(): Promise<HTMLElement> {
  const client = fakeClient({
    failureSummary: () => Promise.resolve([group()]),
    list: () => Promise.resolve({ items: [attempt()], nextCursor: null }),
  });
  render(<IntegrationDiagnosticsScreen client={client} messages={PT} layout="stacked" now={now} />);
  fireEvent.click(await screen.findByTestId('integration-failure-group'));
  return screen.findByTestId('integration-detail-back');
}

/** Listens to `target` for the length of one test. */
function listen(target: EventTarget, onKey: (event: Event) => void): void {
  const controller = new AbortController();
  target.addEventListener('keydown', onKey, { signal: controller.signal });
  cleanups.push(() => controller.abort());
}
const cleanups: (() => void)[] = [];
afterEach(() => cleanups.splice(0).forEach((stop) => stop()));

describe('Escape over the open detail', () => {
  it('leaves the detail open when an inner control has already answered the key', async () => {
    const back = await openDetail();
    listen(back, (event) => event.preventDefault());
    fireEvent.keyDown(back, { key: 'Escape' });
    expect(screen.getByTestId('integration-detail')).toBe(back.closest('[data-testid="integration-detail"]'));
    expect(screen.queryAllByTestId('integration-failures-list')).toHaveLength(0);
  });

  it("closes the detail and still lets the page's other listeners hear the key", async () => {
    const back = await openDetail();
    const heard = vi.fn((event: Event) => event.defaultPrevented);
    listen(document, heard);
    fireEvent.keyDown(back, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('integration-detail')).toBeNull());
    expect(heard).toHaveBeenCalledTimes(1);
    expect(heard).toHaveReturnedWith(false);
  });
});
