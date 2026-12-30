import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PT_BR_RESEARCH_MESSAGES } from '../pt-BR';
import { ResearchRunScreen } from '../research-run-screen';
import { fakeClient, requestView, runView } from './fake-client';
import { NativeScreen } from './native-screen';

afterEach(cleanup);

/** The run screen through the native renderer: read, partly failed, and not read at all. */
describe('the native run screen', () => {
  it('draws the best offer, the table and the source that failed', async () => {
    const latestRun = { id: 'run-1', status: 'COMPLETED', startedAt: null, finishedAt: null };
    const failed = { sourceId: 's2', type: 'VTEX', name: 'Giga', status: 'FAILED' as const, offerCount: 0, ms: 90, error: 'HTTP 403' };
    const client = fakeClient({
      getRequest: () => Promise.resolve(requestView({ latestRun })),
      getRun: () => Promise.resolve(runView({ sourceStats: [failed] })),
    });
    render(
      <NativeScreen>
        <ResearchRunScreen messages={PT_BR_RESEARCH_MESSAGES} client={client} requestId="req-1" />
      </NativeScreen>,
    );
    await waitFor(() => expect(screen.queryByTestId('best-offer-card')).not.toBeNull());
    expect(screen.getByTestId('offers-table')).toBeDefined();
    expect(screen.getByTestId('research-degraded')).toBeDefined();
    expect(screen.getByTestId('source-status-reason-s2').textContent).toContain('HTTP 403');
  });

  it('reads again once from the retry button', async () => {
    const getRequest = vi.fn(() => Promise.reject(new Error('sem rede')));
    render(
      <ResearchRunScreen
        messages={{ ...PT_BR_RESEARCH_MESSAGES, runRetry: 'Ler de novo' }}
        client={fakeClient({ getRequest })}
        requestId="req-1"
      />,
    );
    await waitFor(() => expect(screen.queryByTestId('research-run-retry')).not.toBeNull());
    expect(getRequest).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId('research-run-retry'));
    await waitFor(() => expect(getRequest).toHaveBeenCalledTimes(2));
    expect(screen.getByTestId('research-run-error').textContent).toContain('sem rede');
  });
});
