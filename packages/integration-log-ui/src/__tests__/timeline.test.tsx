// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { CorrelationRef } from '@12-apps/integration-log';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { IntegrationDiagnosticsScreen } from '../diagnostics-screen';
import { PT_BR_INTEGRATION_DIAGNOSTICS_MESSAGES as PT } from '../pt-BR';
import { attempt, deferred, fakeClient, group, minutesAgo, now } from './fake-client';

/**
 * The timeline tab: every attempt for one correlation id of the latest
 * attempt, oldest first, scoped to that attempt's store, paged by the
 * reader's cursor; refused deliveries stand out from the provider's calls.
 */

afterEach(cleanup);

const CURRENT = attempt();
const FAILOVER = attempt({
  id: 'att_2',
  integration: 'infinitepay',
  attempt: 2,
  startedAt: minutesAgo(2),
  durationMs: 640,
  outcome: 'ok',
  error: undefined,
});
const FORGED = attempt({
  id: 'att_3',
  operation: 'webhook.charge',
  direction: 'inbound',
  startedAt: minutesAgo(1),
  durationMs: 4,
  outcome: 'refused',
});

function renderScreen(timeline: ReturnType<typeof vi.fn>, latest = CURRENT) {
  render(
    <IntegrationDiagnosticsScreen
      client={fakeClient({
        failureSummary: () => Promise.resolve([group()]),
        list: () => Promise.resolve({ items: [latest], nextCursor: null }),
        timeline,
      })}
      messages={PT}
      layout="split"
      now={now}
      correlationLabel={(ref) => `${ref.kind}=${ref.value}`}
    />,
  );
}

/** Opens the tab inside `act`, so the timeline's first answer lands within it. */
async function openTimeline(): Promise<void> {
  const tab = await screen.findByTestId('integration-tab-timeline');
  await act(async () => {
    fireEvent.click(tab);
  });
}

function page(attempts: unknown[], nextCursor: string | null = null) {
  return { correlation: { kind: 'order', value: '1841' }, attempts, truncated: nextCursor !== null, nextCursor };
}

describe('the timeline tab', () => {
  it('reads nothing until opened, then lists every attempt for the first correlation id in order', async () => {
    const timeline = vi.fn(() => Promise.resolve(page([CURRENT, FAILOVER, FORGED])));
    renderScreen(timeline);
    await screen.findByTestId('integration-exchange');
    expect(timeline).not.toHaveBeenCalled();

    await openTimeline();

    await waitFor(() => expect(screen.getAllByTestId('integration-timeline-row')).toHaveLength(3));
    expect(timeline).toHaveBeenCalledWith(
      { kind: 'order', value: '1841' },
      { order: 'asc', limit: 100, cursor: null, tenantId: 't_entrega' },
    );
    const rows = screen.getAllByTestId('integration-timeline-row');
    expect(rows.map((row) => row.getAttribute('data-outcome'))).toEqual(['refused', 'ok', 'refused']);
    expect(rows[1]?.textContent).toContain('infinitepay');
    expect(rows[1]?.textContent).toContain('tentativa 2');
    // The attempt the detail is about is the current row.
    expect(rows[0]?.getAttribute('aria-current')).toBe('true');
    await waitFor(() => expect(screen.queryByTestId('integration-exchange')).toBeNull());
  });

  it('labels a refused inbound row as refused by us, and only that row', async () => {
    renderScreen(vi.fn(() => Promise.resolve(page([CURRENT, FAILOVER, FORGED]))));
    await openTimeline();

    const notes = await screen.findAllByTestId('integration-timeline-refused-note');
    expect(notes).toHaveLength(1);
    const forgedRow = screen.getAllByTestId('integration-timeline-row')[2] as HTMLElement;
    expect(within(forgedRow).getByTestId('integration-timeline-refused-note').textContent).toContain(
      'Não é uma chamada do provedor.',
    );
    expect(within(forgedRow).getByText('recusado')).not.toBeNull();
  });

  it('loads the next page with the reader\'s cursor and appends it', async () => {
    const timeline = vi
      .fn()
      .mockResolvedValueOnce(page([CURRENT], 'c1'))
      .mockResolvedValueOnce(page([FAILOVER]));
    renderScreen(timeline);
    await openTimeline();

    fireEvent.click(await screen.findByTestId('integration-timeline-load-more'));

    await waitFor(() => expect(screen.getAllByTestId('integration-timeline-row')).toHaveLength(2));
    expect(timeline).toHaveBeenLastCalledWith(
      { kind: 'order', value: '1841' },
      { order: 'asc', limit: 100, cursor: 'c1', tenantId: 't_entrega' },
    );
    await waitFor(() => expect(screen.queryByTestId('integration-timeline-load-more')).toBeNull());
  });

  it('switches to another correlation id of the same attempt', async () => {
    const timeline = vi.fn((ref: CorrelationRef) => Promise.resolve({ ...page([CURRENT]), correlation: ref }));
    renderScreen(timeline);
    await openTimeline();
    await screen.findByTestId('integration-timeline-row');

    fireEvent.change(screen.getByTestId('integration-timeline-ref'), { target: { value: '1' } });

    await waitFor(() =>
      expect(timeline).toHaveBeenLastCalledWith({ kind: 'payment', value: 'pay_7Hq1' }, expect.anything()),
    );
  });

  it('shows the error with a retry, and the empty and no-correlation states', async () => {
    const timeline = vi
      .fn()
      .mockRejectedValueOnce(new Error('500'))
      .mockResolvedValueOnce(page([]));
    renderScreen(timeline);
    await openTimeline();

    const error = await screen.findByTestId('integration-timeline-error');
    expect(error.textContent).toContain('Não foi possível carregar a linha do tempo.');
    fireEvent.click(within(error).getByRole('button', { name: 'Tentar novamente' }));
    expect((await screen.findByTestId('integration-timeline-empty')).textContent).toContain(
      'Nenhuma tentativa para este id.',
    );
  });

  it('says an attempt without correlation ids has no timeline, and asks nothing', async () => {
    const timeline = vi.fn();
    renderScreen(timeline, attempt({ correlation: {} }));
    await openTimeline();

    expect((await screen.findByTestId('integration-timeline-none')).textContent).toContain(
      'Esta tentativa não tem ids de correlação.',
    );
    expect(timeline).not.toHaveBeenCalled();
  });
  it('never puts a slow "load more" of one correlation id into another id\'s timeline', async () => {
    const orderPage2 = deferred<ReturnType<typeof page>>();
    const timeline = vi.fn((ref: CorrelationRef, options: { cursor: string | null }) => {
      if (ref.kind === 'order') {
        return options.cursor === null
          ? Promise.resolve(page([CURRENT], 'cA'))
          : orderPage2.promise;
      }
      return Promise.resolve({ ...page([FAILOVER]), correlation: ref });
    });
    renderScreen(timeline);
    await openTimeline();
    fireEvent.click(await screen.findByTestId('integration-timeline-load-more'));

    fireEvent.change(screen.getByTestId('integration-timeline-ref'), { target: { value: '1' } });
    await waitFor(() => expect(screen.getAllByTestId('integration-timeline-row')).toHaveLength(1));
    await act(async () => {
      orderPage2.resolve(page([attempt({ id: 'order-page-2', operation: 'order.page2' })]));
    });

    const rows = screen.getAllByTestId('integration-timeline-row');
    expect(rows).toHaveLength(1);
    expect(rows[0]?.textContent).toContain('infinitepay');
    await waitFor(() => expect(screen.queryByText(/order\.page2/)).toBeNull());
    // Nor does the payment timeline inherit the order's cursor.
    await waitFor(() => expect(screen.queryByTestId('integration-timeline-load-more')).toBeNull());
  });

  it('keeps the loaded rows when "load more" fails, with the error and a retry under them', async () => {
    const timeline = vi
      .fn()
      .mockResolvedValueOnce(page([CURRENT, FAILOVER], 'cA'))
      .mockRejectedValueOnce(new Error('502'))
      .mockResolvedValueOnce(page([FORGED]));
    renderScreen(timeline);
    await openTimeline();
    fireEvent.click(await screen.findByTestId('integration-timeline-load-more'));

    expect((await screen.findByTestId('integration-timeline-more-error')).textContent).toContain(
      'Não foi possível carregar a linha do tempo.',
    );
    expect(screen.getAllByTestId('integration-timeline-row')).toHaveLength(2);
    const retry = screen.getByTestId('integration-timeline-load-more');
    expect(retry.textContent).toBe('Tentar novamente');

    fireEvent.click(retry);
    await waitFor(() => expect(screen.getAllByTestId('integration-timeline-row')).toHaveLength(3));
    expect(timeline).toHaveBeenLastCalledWith(
      { kind: 'order', value: '1841' },
      { order: 'asc', limit: 100, cursor: 'cA', tenantId: 't_entrega' },
    );
    await waitFor(() => expect(screen.queryByTestId('integration-timeline-more-error')).toBeNull());
  });
});
