// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { IntegrationDiagnosticsScreen } from '../diagnostics-screen';
import { PT_BR_INTEGRATION_DIAGNOSTICS_MESSAGES as PT } from '../pt-BR';
import { NOW, attempt, fakeClient, group, now } from './fake-client';

/**
 * The detail beside the list: the latest attempt of the chosen group, its
 * redacted request and response side by side, the metadata-only case, and a
 * refused inbound delivery that can never read as the provider's own call.
 */

afterEach(cleanup);

const PAGBANK = group();
const IFOOD = group({ integration: 'ifood', operation: 'orders.poll', errorClass: 'timeout', outcome: 'timeout', count: 9 });

function renderScreen(list: ReturnType<typeof vi.fn>, groups = [PAGBANK, IFOOD]) {
  return render(
    <IntegrationDiagnosticsScreen
      client={fakeClient({ failureSummary: () => Promise.resolve(groups), list })}
      messages={PT}
      layout="split"
      now={now}
      correlationLabel={(ref) => `${ref.kind}=${ref.value}`}
    />,
  );
}

describe('the attempt detail', () => {
  it('opens the first group beside the list and reads its latest failing attempt in the same window', async () => {
    const list = vi.fn(() => Promise.resolve({ items: [attempt()], nextCursor: null }));
    renderScreen(list);

    const detail = await screen.findByTestId('integration-attempt');
    expect(detail.textContent).toContain('pagbank · charge.create · HTTP 401');
    expect(within(detail).getByTestId('integration-attempt-outcome').textContent).toBe('recusado');
    expect(detail.textContent).toContain('298 ms');
    expect(detail.textContent).toContain('order=1841');
    expect(detail.textContent).toContain('payment=pay_7Hq1');
    expect(list).toHaveBeenCalledWith(
      {
        integration: 'pagbank',
        operation: 'charge.create',
        outcome: ['refused'],
        from: new Date(NOW.getTime() - 3_600_000),
        to: NOW,
      },
      { limit: 50, cursor: null },
    );
  });

  it('draws the redacted request and the response side by side', async () => {
    renderScreen(vi.fn(() => Promise.resolve({ items: [attempt()], nextCursor: null })));

    const request = await screen.findByTestId('integration-exchange-request');
    const response = screen.getByTestId('integration-exchange-response');
    expect(screen.getByText('Requisição enviada (redigida)')).not.toBeNull();
    expect(screen.getByText('Resposta recebida')).not.toBeNull();
    expect(request.textContent).toContain('POST https://api.provider.test/charges');
    expect(request.textContent).toContain('authorization: [redacted:bearer]');
    expect(request.textContent).toContain('[redacted:card:len=16:last4=4242]');
    expect(response.textContent).toContain('HTTP 401  ·  298 ms');
    expect(response.textContent).toContain('"code": "UNAUTHORIZED"');
  });

  it('shows the clicked group\'s latest attempt, skipping attempts of another error in the same operation', async () => {
    const list = vi.fn((filters: { integration?: string }) =>
      Promise.resolve(
        filters.integration === 'ifood'
          ? {
              items: [
                attempt({ id: 'other', integration: 'ifood', operation: 'orders.poll', error: { class: 'network', message: 'reset' } }),
                attempt({
                  id: 'poll',
                  integration: 'ifood',
                  operation: 'orders.poll',
                  outcome: 'timeout',
                  response: undefined,
                  error: { class: 'timeout', message: 'aborted after 10000 ms' },
                }),
              ],
              nextCursor: null,
            }
          : { items: [attempt()], nextCursor: null },
      ),
    );
    renderScreen(list);
    await screen.findByTestId('integration-attempt');

    fireEvent.click(screen.getAllByTestId('integration-failure-group')[1] as HTMLElement);

    await waitFor(() => expect(screen.getByTestId('integration-attempt').textContent).toContain('ifood · orders.poll'));
    expect(screen.getByTestId('integration-attempt-outcome').textContent).toBe('timeout');
    expect(screen.getByTestId('integration-exchange-response').textContent).toContain('aborted after 10000 ms');
    expect(screen.getAllByTestId('integration-failure-group')[1]?.getAttribute('aria-current')).toBe('true');
  });

  it('records no message text for a metadata-only integration and says so', async () => {
    const whatsapp = attempt({
      integration: 'whatsapp',
      operation: 'message.send',
      request: { method: 'POST', url: 'https://graph.provider.test/messages' },
      response: { status: 429 },
      error: { class: 'http_4xx', message: 'rate limit', code: '130429' },
    });
    renderScreen(vi.fn(() => Promise.resolve({ items: [whatsapp], nextCursor: null })), [
      group({ integration: 'whatsapp', operation: 'message.send', errorClass: 'http_4xx' }),
    ]);

    const request = await screen.findByTestId('integration-exchange-request');
    expect(request.textContent).toContain('Sem corpo registrado (somente metadados)');
    expect(screen.getByTestId('integration-exchange-response').textContent).toContain(
      'Sem corpo registrado (somente metadados)',
    );
  });

  it('marks a refused inbound delivery as ours, never as the provider\'s call', async () => {
    const forged = attempt({
      integration: 'pagbank',
      operation: 'webhook.charge',
      direction: 'inbound',
      outcome: 'refused',
      response: { status: 401 },
      error: { class: 'http_4xx_auth', message: 'bad signature' },
      meta: { verdict: 'refused', reason: 'bad_signature' },
    });
    renderScreen(vi.fn(() => Promise.resolve({ items: [forged], nextCursor: null })), [
      group({ operation: 'webhook.charge' }),
    ]);

    const banner = await screen.findByTestId('integration-attempt-refused');
    expect(banner.textContent).toContain('Webhook recusado por nós');
    expect(banner.textContent).toContain('Não é uma chamada do provedor.');
    expect(screen.getByText('Requisição recebida (redigida)')).not.toBeNull();
    expect(screen.getByText('Resposta enviada')).not.toBeNull();
    expect(screen.getByTestId('integration-attempt-meta').textContent).toBe('verdict: refused · reason: bad_signature');
  });

  it('shows no refusal banner on an outbound refusal: that one IS the provider answering', async () => {
    renderScreen(vi.fn(() => Promise.resolve({ items: [attempt()], nextCursor: null })));

    await screen.findByTestId('integration-attempt');
    await waitFor(() => expect(screen.queryByTestId('integration-attempt-refused')).toBeNull());
  });

  it('says when the group\'s latest attempt is gone, and retries a failed read', async () => {
    const list = vi
      .fn()
      .mockRejectedValueOnce(new Error('502'))
      .mockResolvedValueOnce({ items: [], nextCursor: null });
    renderScreen(list);

    const error = await screen.findByTestId('integration-attempt-error');
    expect(error.textContent).toContain('Não foi possível carregar a tentativa.');
    fireEvent.click(within(error).getByRole('button', { name: 'Tentar novamente' }));

    const missing = await screen.findByTestId('integration-attempt-missing');
    expect(missing.textContent).toContain('A última tentativa deste grupo não está mais disponível.');
  });
  it('names its two tabs as a tab list, and moves between them with the arrow keys', async () => {
    renderScreen(vi.fn(() => Promise.resolve({ items: [attempt()], nextCursor: null })));
    await screen.findByTestId('integration-attempt');

    const tabs = within(screen.getByRole('tablist', { name: 'Detalhe da tentativa' })).getAllByRole('tab');
    expect(tabs.map((tab) => tab.getAttribute('aria-selected'))).toEqual(['true', 'false']);
    expect(screen.getByRole('tabpanel').textContent).toContain('Requisição enviada (redigida)');

    fireEvent.keyDown(tabs[0] as HTMLElement, { key: 'ArrowRight' });

    await waitFor(() => expect(screen.getByTestId('integration-tab-timeline').getAttribute('aria-selected')).toBe('true'));
  });

  it('reads the error class in the person\'s words in the response, the raw class only in the copied text', async () => {
    renderScreen(vi.fn(() => Promise.resolve({ items: [attempt()], nextCursor: null })));

    const response = await screen.findByTestId('integration-exchange-response');
    expect(response.textContent).toContain('HTTP 4xx · autenticação · UNAUTHORIZED · invalid token');
    expect(response.textContent).not.toContain('http_4xx_auth');
  });
});
