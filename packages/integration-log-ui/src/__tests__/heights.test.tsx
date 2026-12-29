// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { IntegrationDiagnosticsClient } from '../client';
import { IntegrationDiagnosticsScreen } from '../diagnostics-screen';
import { PT_BR_INTEGRATION_DIAGNOSTICS_MESSAGES as PT } from '../pt-BR';
import { attempt, deferred, fakeClient, group, now } from './fake-client';

/** The two heights the browser build measures: a body's cap, and the pane's while attempts load (FUT-7303). */

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const NEWEST = { items: [attempt()], nextCursor: null };

/** A window of this size: every `max-width` query answers from `width`. */
function windowOf(width: number, height: number): void {
  vi.stubGlobal('innerHeight', height);
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: width <= Number(/max-width:\s*([\d.]+)px/u.exec(query)?.[1] ?? -1),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
  }));
}

/** A drawn length in px, whichever unit the theme wrote it in. */
const px = (length: string): number => parseFloat(length) * (length.endsWith('rem') ? 16 : 1);

describe('the height of a request or response body', () => {
  it('is capped at 60% of a wide window, 45% of a phone, and the body scrolls inside it', async () => {
    const client = fakeClient({ failureSummary: () => Promise.resolve([group()]), list: () => Promise.resolve(NEWEST) });
    for (const [width, cap] of [[1280, 600], [390, 450]] as const) {
      windowOf(width, 1000);
      const { unmount } = render(<IntegrationDiagnosticsScreen client={client} messages={PT} layout="split" now={now} />);
      for (const testId of ['integration-exchange-request', 'integration-exchange-response']) {
        const { maxHeight, overflowY } = getComputedStyle(await screen.findByTestId(testId));
        expect([px(maxHeight), overflowY]).toEqual([cap, 'auto']);
      }
      unmount();
    }
  });
});

describe('the detail beside the list while the next attempts load', () => {
  it('keeps the height it had, and lets it go once they are drawn', async () => {
    const rect = HTMLElement.prototype.getBoundingClientRect;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const own = rect.call(this);
      return this.dataset.testid === 'integration-detail' ? new DOMRect(own.x, own.y, own.width, 412.5) : own;
    });
    const next = deferred<typeof NEWEST>();
    const list = vi.fn<IntegrationDiagnosticsClient['list']>().mockResolvedValueOnce(NEWEST).mockReturnValue(next.promise);
    const failureSummary = () => Promise.resolve([group(), group({ integration: 'ifood', operation: 'orders.poll' })]);
    render(<IntegrationDiagnosticsScreen client={fakeClient({ failureSummary, list })} messages={PT} layout="split" now={now} />);
    await screen.findByTestId('integration-attempt');

    fireEvent.click(screen.getAllByTestId('integration-failure-group')[1] as HTMLElement);
    await screen.findByTestId('integration-attempt-loading');
    expect(getComputedStyle(screen.getByTestId('integration-detail')).minHeight).toBe('412.5px');

    await act(async () => next.resolve({ items: [attempt({ integration: 'ifood', operation: 'orders.poll' })], nextCursor: null }));
    await waitFor(() => expect(screen.queryByTestId('integration-attempt-loading')).toBeNull());
    expect(getComputedStyle(screen.getByTestId('integration-detail')).minHeight).not.toBe('412.5px');
  });
});
