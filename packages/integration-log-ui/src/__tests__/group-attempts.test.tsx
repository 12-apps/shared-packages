// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { IntegrationAttempt } from '@12-apps/integration-log';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { IntegrationDiagnosticsScreen } from '../diagnostics-screen';
import { PT_BR_INTEGRATION_DIAGNOSTICS_MESSAGES as PT } from '../pt-BR';
import { attempt, fakeClient, group, minutesAgo, now } from './fake-client';

/**
 * Every attempt of the open group (FUT-6360): a group's row counts its
 * attempts, the detail lists each one (time, store, HTTP status, error code and
 * message), and any of them opens, not only the newest. WhatsApp's Embedded
 * Signup exchanges a code twice per connection; both must be reachable.
 */

afterEach(cleanup);

const SIGNUP = group({ integration: 'whatsapp', operation: 'signup.token', errorClass: 'http_4xx', count: 3 });

function signupAttempt(id: string, minutes: number, overrides: Partial<IntegrationAttempt> = {}): IntegrationAttempt {
  return attempt({
    id,
    integration: 'whatsapp',
    operation: 'signup.token',
    correlation: { whatsappSignup: `sig-${id}` },
    tenantId: 't_entrega',
    startedAt: minutesAgo(minutes),
    request: { method: 'GET', url: 'https://graph.facebook.com/v23.0/oauth/access_token' },
    response: { status: 400 },
    error: { class: 'http_4xx', message: `redirect_uri refused (${id})`, code: '100' },
    meta: { errorSubcode: '36008' },
    ...overrides,
  });
}

const NEWEST = signupAttempt('att_new', 1);
const MIDDLE = signupAttempt('att_mid', 2, { tenantId: 't_mesa', response: { status: 401 }, error: { class: 'http_4xx', message: 'expired code', code: '190' }, meta: {} });
const OLDEST = signupAttempt('att_old', 5);

function renderScreen(list: ReturnType<typeof vi.fn>, extra: Partial<Parameters<typeof IntegrationDiagnosticsScreen>[0]> = {}) {
  return render(
    <IntegrationDiagnosticsScreen
      client={fakeClient({
        failureSummary: () => Promise.resolve([SIGNUP]),
        list,
        listTenants: () => Promise.resolve([{ id: 't_entrega', name: 'Entrega Sabor' }, { id: 't_mesa', name: 'Mesa Boa' }]),
      })}
      messages={PT}
      layout="split"
      now={now}
      {...extra}
    />,
  );
}

const rows = (): HTMLElement[] => screen.getAllByTestId('integration-group-attempt');

describe("the open group's attempts (FUT-6360)", () => {
  it('lists every attempt with its time, store, HTTP status, code and message, newest open first', async () => {
    renderScreen(vi.fn(() => Promise.resolve({ items: [NEWEST, MIDDLE, OLDEST], nextCursor: null })));

    const list = await screen.findByTestId('integration-group-attempts');
    expect(list.textContent).toContain('3 tentativas');
    await waitFor(() => expect(rows()[1]?.textContent).toContain('Mesa Boa'));
    expect(rows().map((row) => row.getAttribute('data-attempt-id'))).toEqual(['att_new', 'att_mid', 'att_old']);
    const middle = rows()[1]?.textContent ?? '';
    expect(middle).toContain(PT.time(MIDDLE.startedAt));
    expect(middle).toContain('HTTP 401');
    expect(middle).toContain('190');
    expect(middle).toContain('expired code');
    expect(rows()[0]?.getAttribute('aria-current')).toBe('true');
    expect(screen.getByTestId('integration-attempt').textContent).toContain('sig-att_new');
  });

  it('opens any attempt of the list, and copies that one for support', async () => {
    const copyText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
    renderScreen(vi.fn(() => Promise.resolve({ items: [NEWEST, MIDDLE, OLDEST], nextCursor: null })), { copyText });
    await screen.findByTestId('integration-group-attempts');

    fireEvent.click(rows()[2] as HTMLElement);

    await waitFor(() => expect(rows()[2]?.getAttribute('aria-current')).toBe('true'));
    expect(rows()[0]?.getAttribute('aria-current')).toBeNull();
    expect(screen.getByTestId('integration-attempt').textContent).toContain('sig-att_old');
    fireEvent.click(screen.getByTestId('integration-copy-support'));
    await waitFor(() => expect(copyText).toHaveBeenCalledTimes(1));
    expect(copyText.mock.calls[0]?.[0]).toContain('id: att_old');
  });

  it('reads the code as the host spells it: a code and its subcode', async () => {
    const errorCode = (item: IntegrationAttempt): string | null =>
      [item.error?.code, item.meta?.errorSubcode].filter((part) => part !== undefined && part !== null).join('/') || null;
    renderScreen(vi.fn(() => Promise.resolve({ items: [NEWEST, MIDDLE, OLDEST], nextCursor: null })), { errorCode });
    await screen.findByTestId('integration-group-attempts');

    expect(rows()[0]?.textContent).toContain('100/36008');
    expect(rows()[1]?.textContent).toContain('190');
    expect(rows()[1]?.textContent).not.toContain('190/');
  });

  it('reads the pages until the group is complete, keeping only its own attempts', async () => {
    const other = attempt({ id: 'att_other', integration: 'whatsapp', operation: 'signup.token', error: { class: 'timeout', message: 'slow' } });
    const list = vi
      .fn()
      .mockResolvedValueOnce({ items: [NEWEST, other], nextCursor: 'c1' })
      .mockResolvedValueOnce({ items: [MIDDLE, OLDEST], nextCursor: 'c2' });
    renderScreen(list);
    await screen.findByTestId('integration-group-attempts');

    expect(rows()).toHaveLength(3);
    expect(list).toHaveBeenCalledTimes(2);
    expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ operation: 'signup.token' }), { limit: 100, cursor: 'c1' });
    await waitFor(() => expect(screen.queryByTestId('integration-group-attempts-truncated')).toBeNull());
  });

  it('says when it lists only the newest of a larger group', async () => {
    const many = Array.from({ length: 100 }, (_, index) => signupAttempt(`att_${index}`, index + 1));
    const list = vi.fn((_filters: unknown, options: { cursor: string | null }) =>
      Promise.resolve({ items: many.map((item) => ({ ...item, id: `${item.id}-${options.cursor ?? 'p0'}` })), nextCursor: `${options.cursor ?? 'p'}x` }),
    );
    render(
      <IntegrationDiagnosticsScreen
        client={fakeClient({ failureSummary: () => Promise.resolve([{ ...SIGNUP, count: 900 }]), list })}
        messages={PT}
        layout="split"
        now={now}
      />,
    );

    const note = await screen.findByTestId('integration-group-attempts-truncated');
    expect(note.textContent).toBe('Mostrando as 500 mais recentes.');
    expect(within(screen.getByTestId('integration-group-attempts')).getByRole('heading').textContent).toBe('500 de 900 tentativas');
    expect(list).toHaveBeenCalledTimes(5);
  });

  it('opens on the newest again after a new window, and when the group is opened again', async () => {
    renderScreen(vi.fn(() => Promise.resolve({ items: [NEWEST, MIDDLE, OLDEST], nextCursor: null })));
    await screen.findByTestId('integration-group-attempts');
    fireEvent.click(rows()[2] as HTMLElement);
    await waitFor(() => expect(rows()[2]?.getAttribute('aria-current')).toBe('true'));

    fireEvent.click(screen.getByTestId('integration-window-24'));

    await waitFor(() => expect(rows()[0]?.getAttribute('aria-current')).toBe('true'));
    expect(screen.getByTestId('integration-attempt').textContent).toContain('sig-att_new');

    fireEvent.click(rows()[1] as HTMLElement);
    await waitFor(() => expect(rows()[1]?.getAttribute('aria-current')).toBe('true'));
    fireEvent.click(screen.getByTestId('integration-failure-group'));

    await waitFor(() => expect(rows()[0]?.getAttribute('aria-current')).toBe('true'));
  });

  it('never counts fewer attempts than it lists: a row recorded after the summary is listed and counted', async () => {
    const late = signupAttempt('att_late', 0);
    renderScreen(vi.fn(() => Promise.resolve({ items: [late, NEWEST, MIDDLE, OLDEST], nextCursor: null })));
    const list = await screen.findByTestId('integration-group-attempts');
    expect(within(list).getByRole('heading').textContent).toBe('4 tentativas');
    expect(rows()).toHaveLength(4);
  });

  it('says the attempts are past what it scans, not gone, when a busier error filled the pages', async () => {
    const busy = Array.from({ length: 100 }, (_, index) =>
      attempt({ id: `busy_${index}`, integration: 'whatsapp', operation: 'signup.token', error: { class: 'http_5xx', message: 'down' } }),
    );
    const list = vi.fn((_filters: unknown, options: { cursor: string | null }) =>
      Promise.resolve({ items: busy.map((item) => ({ ...item, id: `${item.id}-${options.cursor ?? 'p'}` })), nextCursor: `${options.cursor ?? 'p'}x` }),
    );
    renderScreen(list);
    const note = await screen.findByTestId('integration-attempt-missing');
    expect(note.textContent).toContain('além das 500 mais recentes');
    expect(list).toHaveBeenCalledTimes(5);
  });

  it('draws no list for a group of one attempt: the detail is that attempt', async () => {
    renderScreen(vi.fn(() => Promise.resolve({ items: [NEWEST], nextCursor: null })));
    await screen.findByTestId('integration-attempt');
    await waitFor(() => expect(screen.queryByTestId('integration-group-attempts')).toBeNull());
  });
});
