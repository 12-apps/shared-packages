// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { IntegrationDiagnosticsClient } from '../client';
import { IntegrationDiagnosticsScreen } from '../diagnostics-screen';
import { PT_BR_INTEGRATION_DIAGNOSTICS_MESSAGES as PT } from '../pt-BR';
import { NOW, attempt, deferred, fakeClient, group, now } from './fake-client';

/**
 * The screen's controls: the 1/24/48 h window, the store filter (drawn only
 * when the HOST's client lists stores — scope is the client's), the
 * integration filter, and the narrow layout where the detail opens over the
 * list with a way back.
 */

afterEach(cleanup);

const HOUR = 3_600_000;
const latest = () => Promise.resolve({ items: [attempt()], nextCursor: null });
const IFOOD = group({ integration: 'ifood', operation: 'orders.poll', errorClass: 'timeout' });

describe('the window selector', () => {
  it('offers 1 h, 24 h and 48 h on one control and re-reads the summary over the chosen window', async () => {
    const failureSummary = vi.fn(() => Promise.resolve([group()]));
    render(
      <IntegrationDiagnosticsScreen client={fakeClient({ failureSummary, list: latest })} messages={PT} layout="split" now={now} />,
    );
    await screen.findByTestId('integration-attempt');
    expect(['1 h', '24 h', '48 h'].map((label) => screen.getByRole('button', { name: label }))).toHaveLength(3);
    expect(screen.getByTestId('integration-window-1').getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(screen.getByTestId('integration-window-48'));

    await waitFor(() =>
      expect(failureSummary).toHaveBeenLastCalledWith({ from: new Date(NOW.getTime() - 48 * HOUR), to: NOW }, {}, { limit: 50 }),
    );
    expect(screen.getByTestId('integration-window-48').getAttribute('aria-pressed')).toBe('true');
  });
});

describe('the store filter', () => {
  it('is not drawn, and no tenant is ever sent, when the client lists no stores', async () => {
    const failureSummary = vi.fn<IntegrationDiagnosticsClient['failureSummary']>(() => Promise.resolve([group()]));
    const list = vi.fn<IntegrationDiagnosticsClient['list']>(latest);
    render(<IntegrationDiagnosticsScreen client={fakeClient({ failureSummary, list })} messages={PT} layout="split" now={now} />);
    await screen.findByTestId('integration-attempt');

    await waitFor(() => expect(screen.queryByTestId('integration-filter-tenant')).toBeNull());
    expect(failureSummary.mock.calls.every(([, filters]) => !filters || !('tenantId' in filters))).toBe(true);
    expect(list.mock.calls.every(([filters]) => !filters || !('tenantId' in filters))).toBe(true);
  });

  it('narrows the summary and the latest attempt to the chosen store, and names it on each row', async () => {
    const failureSummary = vi.fn(() => Promise.resolve([group()]));
    const list = vi.fn(latest);
    render(
      <IntegrationDiagnosticsScreen
        client={fakeClient({
          failureSummary,
          list,
          listTenants: () => Promise.resolve([{ id: 't_1', name: 'Loja Centro' }]),
        })}
        messages={PT}
        layout="split"
        now={now}
      />,
    );
    const select = await screen.findByTestId('integration-filter-tenant');
    expect(screen.getByRole('option', { name: 'Todas as lojas' })).not.toBeNull();

    fireEvent.change(select, { target: { value: 't_1' } });

    await waitFor(() => expect(failureSummary).toHaveBeenLastCalledWith(expect.anything(), { tenantId: 't_1' }, { limit: 50 }));
    await waitFor(() => expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ tenantId: 't_1' }), expect.anything()));
    await waitFor(() => expect(screen.getByTestId('integration-failure-group').textContent).toContain('Loja Centro'));
  });
});

describe('the integration filter', () => {
  it('offers the integrations the summary showed and keeps offering them once one is picked', async () => {
    const failureSummary = vi.fn((_window: unknown, filters: { integration?: string }) =>
      Promise.resolve(filters.integration === 'ifood' ? [IFOOD] : [group(), IFOOD]),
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
    await waitFor(() => expect(screen.getAllByTestId('integration-failure-group')).toHaveLength(2));
    // The options are learnt from the summary: pick one only once it is offered.
    await screen.findByRole('option', { name: 'iFood' });

    fireEvent.change(screen.getByTestId('integration-filter-integration'), { target: { value: 'ifood' } });

    await waitFor(() => expect(screen.getAllByTestId('integration-failure-group')).toHaveLength(1));
    expect(failureSummary).toHaveBeenLastCalledWith(expect.anything(), { integration: 'ifood' }, { limit: 50 });
    expect(screen.getByRole('option', { name: 'PagBank' })).not.toBeNull();
    expect(screen.getByRole('option', { name: 'Todas as integrações' })).not.toBeNull();
  });
});

describe('the narrow layout', () => {
  it('opens the detail over the list on a tap, and goes back to the list', async () => {
    render(
      <IntegrationDiagnosticsScreen
        client={fakeClient({ failureSummary: () => Promise.resolve([group(), IFOOD]), list: latest })}
        messages={PT}
        layout="stacked"
        now={now}
      />,
    );
    await waitFor(() => expect(screen.getAllByTestId('integration-failure-group')).toHaveLength(2));
    // Nothing is open, so there is nothing to copy yet.
    await waitFor(() => expect(screen.queryByTestId('integration-detail')).toBeNull());
    expect(screen.getByTestId('integration-copy-support').hasAttribute('disabled')).toBe(true);

    fireEvent.click(screen.getAllByTestId('integration-failure-group')[0] as HTMLElement);

    await screen.findByTestId('integration-attempt');
    await waitFor(() => expect(screen.queryByTestId('integration-failures-list')).toBeNull());
    // Focus goes to the next action: the way back, not the top of the page.
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('integration-detail-back')));
    fireEvent.click(screen.getByTestId('integration-detail-back'));
    // ...and returns to the row that was opened.
    await waitFor(() => expect(document.activeElement).toBe(screen.getAllByTestId('integration-failure-group')[0]));
    expect(screen.getByTestId('integration-failures-list')).not.toBeNull();
    await waitFor(() => expect(screen.queryByTestId('integration-detail')).toBeNull());
  });
});

describe('the narrow layout, by keyboard', () => {
  it('closes the detail with Escape, back onto the row that was opened', async () => {
    render(
      <IntegrationDiagnosticsScreen
        client={fakeClient({ failureSummary: () => Promise.resolve([group(), IFOOD]), list: latest })}
        messages={PT}
        layout="stacked"
        now={now}
      />,
    );
    await waitFor(() => expect(screen.getAllByTestId('integration-failure-group')).toHaveLength(2));
    fireEvent.click(screen.getAllByTestId('integration-failure-group')[1] as HTMLElement);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('integration-detail-back')));

    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });

    await waitFor(() => expect(document.activeElement).toBe(screen.getAllByTestId('integration-failure-group')[1]));
    await waitFor(() => expect(screen.queryByTestId('integration-detail')).toBeNull());
  });
});

describe('a window or filter switch', () => {
  it('leaves no detail of the old window beside the new one\'s loading or error, and nothing to copy', async () => {
    const second = deferred<ReturnType<typeof group>[]>();
    const failureSummary = vi
      .fn<IntegrationDiagnosticsClient['failureSummary']>()
      .mockResolvedValueOnce([group()])
      .mockReturnValueOnce(second.promise);
    render(
      <IntegrationDiagnosticsScreen
        client={fakeClient({ failureSummary, list: latest })}
        messages={PT}
        layout="split"
        now={now}
      />,
    );
    await screen.findByTestId('integration-attempt');

    fireEvent.click(screen.getByTestId('integration-window-48'));

    // Loading: the old window's detail is gone, and copy has nothing to act on.
    await screen.findByTestId('integration-failures-loading');
    await waitFor(() => expect(screen.queryByTestId('integration-attempt')).toBeNull());
    expect(screen.getByTestId('integration-copy-support').hasAttribute('disabled')).toBe(true);

    await act(async () => {
      second.reject(new Error('503'));
    });
    await screen.findByTestId('integration-failures-error');
    await waitFor(() => expect(screen.queryByTestId('integration-detail')).toBeNull());
    expect(screen.getByTestId('integration-copy-support').hasAttribute('disabled')).toBe(true);
  });

  it('drops a slow latest attempt of the group clicked BEFORE the current one', async () => {
    const slow = deferred<{ items: ReturnType<typeof attempt>[]; nextCursor: null }>();
    const list = vi.fn<IntegrationDiagnosticsClient['list']>((filters) =>
      filters?.integration === 'pagbank'
        ? slow.promise
        : Promise.resolve({
            items: [attempt({ id: 'poll', integration: 'ifood', operation: 'orders.poll', outcome: 'refused', error: { class: 'timeout', message: 't' } })],
            nextCursor: null,
          }),
    );
    render(
      <IntegrationDiagnosticsScreen
        client={fakeClient({ failureSummary: () => Promise.resolve([group(), IFOOD]), list })}
        messages={PT}
        layout="split"
        now={now}
      />,
    );
    await screen.findByTestId('integration-attempt-loading');

    fireEvent.click(screen.getAllByTestId('integration-failure-group')[1] as HTMLElement);
    await waitFor(() => expect(screen.getByTestId('integration-attempt').textContent).toContain('ifood · orders.poll'));
    await act(async () => {
      slow.resolve({ items: [attempt()], nextCursor: null });
    });

    expect(screen.getByTestId('integration-attempt').textContent).toContain('ifood · orders.poll');
  });

  it('drops a "load more" that answers after the window changed', async () => {
    const more = deferred<ReturnType<typeof group>[]>();
    const page = (count: number, prefix: string) =>
      Array.from({ length: count }, (_unused, index) => group({ operation: `${prefix}.${index}` }));
    const failureSummary = vi
      .fn<IntegrationDiagnosticsClient['failureSummary']>()
      .mockResolvedValueOnce(page(50, 'h1'))
      .mockReturnValueOnce(more.promise)
      .mockResolvedValueOnce(page(1, 'h24'));
    render(
      <IntegrationDiagnosticsScreen
        client={fakeClient({ failureSummary, list: () => Promise.resolve({ items: [], nextCursor: null }) })}
        messages={PT}
        layout="split"
        now={now}
      />,
    );
    await waitFor(() => expect(screen.getAllByTestId('integration-failure-group')).toHaveLength(50));
    fireEvent.click(screen.getByTestId('integration-failures-load-more'));

    fireEvent.click(screen.getByTestId('integration-window-24'));
    await waitFor(() => expect(screen.getAllByTestId('integration-failure-group')).toHaveLength(1));
    await act(async () => {
      more.resolve(page(100, 'h1'));
    });

    expect(screen.getAllByTestId('integration-failure-group')).toHaveLength(1);
    expect(screen.getByTestId('integration-failure-group').textContent).toContain('h24.0');
  });
});
