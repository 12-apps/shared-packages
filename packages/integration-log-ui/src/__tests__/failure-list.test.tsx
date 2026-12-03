// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { IntegrationDiagnosticsScreen } from '../diagnostics-screen';
import { PT_BR_INTEGRATION_DIAGNOSTICS_MESSAGES as PT } from '../pt-BR';
import { NOW, attempt, deferred, fakeClient, group, minutesAgo, now } from './fake-client';

/**
 * The failures list (FUT-571, option A): one row per integration + operation +
 * error, in the reader's order, with its count, error and age; every async
 * state drawn; and "load more" widening the summary up to the reader's cap.
 */

afterEach(cleanup);

const latest = () => Promise.resolve({ items: [attempt()], nextCursor: null });

function rows(): HTMLElement[] {
  return screen.getAllByTestId('integration-failure-group');
}

describe('the failures list', () => {
  it('draws one row per group in the order the reader returned them, with count, error and age', async () => {
    const failureSummary = vi.fn(() =>
      Promise.resolve([
        group(),
        group({ integration: 'ifood', operation: 'orders.poll', errorClass: 'timeout', count: 9, lastSeen: minutesAgo(12) }),
      ]),
    );
    render(
      <IntegrationDiagnosticsScreen
        client={fakeClient({ failureSummary, list: latest })}
        messages={PT}
        layout="split"
        now={now}
        integrationName={(id) => ({ pagbank: 'PagBank', ifood: 'iFood' })[id] ?? id}
      />,
    );

    await waitFor(() => expect(rows()).toHaveLength(2));
    const [first, second] = rows();
    expect(first?.textContent).toContain('PagBank · charge.create');
    expect(first?.textContent).toContain('14×');
    expect(first?.textContent).toContain('HTTP 4xx · autenticação');
    expect(first?.textContent).toContain('há 3 min');
    expect(second?.textContent).toContain('iFood · orders.poll');
    expect(second?.textContent).toContain('Timeout');
    expect(second?.textContent).toContain('há 12 min');
    // The window the screen opens on is the prototype's: the last hour.
    expect(failureSummary).toHaveBeenCalledWith(
      { from: new Date(NOW.getTime() - 3_600_000), to: NOW },
      {},
      { limit: 50 },
    );
  });

  it('shows the loading state until the summary answers', async () => {
    const pending = deferred<never[]>();
    render(
      <IntegrationDiagnosticsScreen
        client={fakeClient({ failureSummary: () => pending.promise })}
        messages={PT}
        layout="split"
        now={now}
      />,
    );

    expect(screen.getByTestId('integration-failures-loading').textContent).toContain('Carregando…');
    pending.resolve([]);
    await waitFor(() => expect(screen.queryByTestId('integration-failures-loading')).toBeNull());
  });

  it('says nothing failed in the chosen window, and in that window\'s words', async () => {
    render(
      <IntegrationDiagnosticsScreen
        client={fakeClient({ failureSummary: () => Promise.resolve([]) })}
        messages={PT}
        layout="split"
        initialHours={24}
        now={now}
      />,
    );

    const empty = await screen.findByTestId('integration-failures-empty');
    expect(empty.textContent).toContain('Nenhuma falha nas últimas 24 h');
    await waitFor(() => expect(screen.queryByTestId('integration-detail')).toBeNull());
  });

  it('shows the error with a retry that asks again', async () => {
    const failureSummary = vi
      .fn()
      .mockRejectedValueOnce(new Error('503'))
      .mockResolvedValueOnce([group()]);
    render(
      <IntegrationDiagnosticsScreen
        client={fakeClient({ failureSummary, list: latest })}
        messages={PT}
        layout="split"
        now={now}
      />,
    );

    const error = await screen.findByTestId('integration-failures-error');
    expect(error.textContent).toContain('Não foi possível carregar as falhas.');
    fireEvent.click(within(error).getByRole('button', { name: 'Tentar novamente' }));

    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(failureSummary).toHaveBeenCalledTimes(2);
  });

  it('loads more groups by widening the limit, and stops offering it on a short page', async () => {
    const page = (count: number) =>
      Array.from({ length: count }, (_unused, index) => group({ operation: `op.${index}` }));
    const failureSummary = vi
      .fn()
      .mockResolvedValueOnce(page(50))
      .mockResolvedValueOnce(page(61));
    render(
      <IntegrationDiagnosticsScreen
        client={fakeClient({ failureSummary, list: () => Promise.resolve({ items: [], nextCursor: null }) })}
        messages={PT}
        layout="split"
        now={now}
      />,
    );

    await waitFor(() => expect(rows()).toHaveLength(50));
    fireEvent.click(screen.getByTestId('integration-failures-load-more'));

    await waitFor(() => expect(rows()).toHaveLength(61));
    expect(failureSummary).toHaveBeenLastCalledWith(expect.anything(), {}, { limit: 100 });
    await waitFor(() => expect(screen.queryByTestId('integration-failures-load-more')).toBeNull());
  });
  it('marks a refused group in the list with the amber "recusado" chip, and a failure group with none', async () => {
    render(
      <IntegrationDiagnosticsScreen
        client={fakeClient({
          failureSummary: () =>
            Promise.resolve([
              group({ operation: 'webhook.charge', outcome: 'refused' }),
              group({ integration: 'ifood', operation: 'orders.poll', errorClass: 'timeout', outcome: 'timeout' }),
            ]),
          list: latest,
        })}
        messages={PT}
        layout="split"
        now={now}
      />,
    );

    await waitFor(() => expect(rows()).toHaveLength(2));
    const [refused, failed] = rows();
    expect(refused?.getAttribute('data-outcome')).toBe('refused');
    expect(within(refused as HTMLElement).getByTestId('integration-failure-group-refused').textContent).toBe('recusado');
    expect(failed?.getAttribute('data-outcome')).toBe('timeout');
    await waitFor(() => expect(within(failed as HTMLElement).queryByTestId('integration-failure-group-refused')).toBeNull());
    // A list of rows, named, for a screen reader.
    expect(within(screen.getByRole('list', { name: PT.title })).getAllByRole('listitem')).toHaveLength(2);
  });

  it('offers the wider windows as the empty state\'s next step', async () => {
    const failureSummary = vi
      .fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([group()]);
    render(
      <IntegrationDiagnosticsScreen
        client={fakeClient({ failureSummary, list: latest })}
        messages={PT}
        layout="split"
        now={now}
      />,
    );

    const empty = await screen.findByTestId('integration-failures-empty');
    expect(within(empty).getAllByRole('button').map((button) => button.textContent)).toEqual(['Ver 24 h', 'Ver 48 h']);
    fireEvent.click(within(empty).getByRole('button', { name: 'Ver 24 h' }));

    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(failureSummary).toHaveBeenLastCalledWith({ from: new Date(NOW.getTime() - 24 * 3_600_000), to: NOW }, {}, { limit: 50 });
    expect(screen.getByTestId('integration-window-24').getAttribute('aria-pressed')).toBe('true');
  });
});
