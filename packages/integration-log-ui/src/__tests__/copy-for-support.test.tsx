// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { IntegrationDiagnosticsScreen } from '../diagnostics-screen';
import { supportText } from '../format';
import { PT_BR_INTEGRATION_DIAGNOSTICS_MESSAGES as PT } from '../pt-BR';
import { attempt, deferred, fakeClient, group, now } from './fake-client';

/**
 * "Copiar p/ suporte": one tap puts the latest attempt, its correlation ids
 * and its redacted exchange on the clipboard, and says whether it worked.
 */

afterEach(cleanup);

function renderScreen(copyText: (text: string) => Promise<void>, list = () => Promise.resolve({ items: [attempt()], nextCursor: null })) {
  render(
    <IntegrationDiagnosticsScreen
      client={fakeClient({
        failureSummary: () => Promise.resolve([group()]),
        list,
        listTenants: () => Promise.resolve([{ id: 't_entrega', name: 'Loja Centro' }]),
      })}
      messages={PT}
      layout="split"
      now={now}
      copyText={copyText}
    />,
  );
}

describe('copy for support', () => {
  it('is disabled until an attempt is on screen', async () => {
    const pending = deferred<{ items: never[]; nextCursor: null }>();
    renderScreen(vi.fn(), () => pending.promise);

    const button = await screen.findByTestId('integration-copy-support');
    expect(button.hasAttribute('disabled')).toBe(true);
    pending.resolve({ items: [], nextCursor: null });
    await screen.findByTestId('integration-attempt-missing');
    expect(screen.getByTestId('integration-copy-support').hasAttribute('disabled')).toBe(true);
  });

  it('copies the attempt with its correlation ids in one tap and confirms it, the store as its id only', async () => {
    const copyText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
    renderScreen(copyText);
    await screen.findByTestId('integration-attempt');
    await waitFor(() => expect(screen.getByRole('option', { name: 'Loja Centro' })).not.toBeNull());

    fireEvent.click(screen.getByTestId('integration-copy-support'));

    await waitFor(() => expect(screen.getByTestId('integration-copy-support').textContent).toBe('Copiado'));
    expect(copyText).toHaveBeenCalledTimes(1);
    const text = copyText.mock.calls[0]?.[0];
    expect(text).toBe(supportText(attempt()));
    expect(text).toContain('correlation.order: 1841');
    expect(text).toContain('correlation.payment: pay_7Hq1');
    // Only the record: the store list's name is on screen, never added to the copied text.
    expect(text).toContain('tenant: t_entrega');
    expect(text).not.toContain('Loja Centro');
  });

  it('says it could not copy when the host writer throws instead of rejecting', async () => {
    renderScreen(() => {
      throw new Error('no clipboard permission');
    });
    await screen.findByTestId('integration-attempt');

    fireEvent.click(screen.getByTestId('integration-copy-support'));

    await waitFor(() =>
      expect(screen.getByTestId('integration-copy-support').textContent).toBe('Não foi possível copiar'),
    );
  });

  it('says so when the clipboard refuses', async () => {
    renderScreen(vi.fn(() => Promise.reject(new Error('denied'))));
    await screen.findByTestId('integration-attempt');

    fireEvent.click(screen.getByTestId('integration-copy-support'));

    await waitFor(() =>
      expect(screen.getByTestId('integration-copy-support').textContent).toBe('Não foi possível copiar'),
    );
  });
});

describe('supportText', () => {
  it('carries identity, error, metadata and the redacted exchange, and nothing unredacted', () => {
    const text = supportText(attempt({ meta: { verdict: 'refused' } }));

    expect(text).toContain('integration: pagbank');
    expect(text).toContain('operation: charge.create');
    expect(text).toContain('outcome: refused');
    expect(text).toContain('id: att_1');
    expect(text).toContain('startedAt: 2026-12-03T07:41:00.000Z');
    expect(text).toContain('error: http_4xx_auth [UNAUTHORIZED] invalid token');
    expect(text).toContain('meta.verdict: refused');
    expect(text).toContain('--- request\nPOST https://api.provider.test/charges\nauthorization: [redacted:bearer]');
    expect(text).toContain('"number": "[redacted:card:len=16:last4=4242]"');
    expect(text).toContain('--- response\nstatus: 401');
  });

  it('leaves out the sections a metadata-only attempt does not have', () => {
    const text = supportText(attempt({ request: undefined, response: undefined, error: undefined, correlation: {} }));

    expect(text).not.toContain('--- request');
    expect(text).not.toContain('--- response');
    expect(text).not.toContain('correlation.');
  });
});
