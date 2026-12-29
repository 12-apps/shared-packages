// @vitest-environment jsdom
import { cleanup, configure, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CLINIC_LIVE_MESSAGES, CLINIC_MESSAGES } from '../../__tests__/host-copy';
import type { LiveActivity } from '../../live';
import { createWebNotifications } from '../create-web-notifications';
import type { NotificationsTransport } from '../transport';

configure({ asyncUtilTimeout: 5_000 });

const VISIT: LiveActivity = {
  id: 'visit-42',
  kind: 'visit',
  title: 'Consulta em andamento',
  body: 'A Nina já está com a veterinária.',
  link: '/consultas/42',
  steps: [{ id: 'placed', label: 'Recebido' }],
  activeStepId: 'placed',
  updatedAt: '2026-08-13T09:05:00.000Z',
};

const transport: NotificationsTransport = {
  get: <T,>(url: string) => Promise.resolve((url.includes('unread-count') ? { count: 0 } : { items: [], nextCursor: null }) as T),
  send: <T,>() => Promise.resolve({ ok: true as const, data: {} as T }),
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.localStorage.clear();
});

/** A visit that starts with the record of an earlier one, before anything was marked in this document. */
describe('the bell of a reader who has been here before', () => {
  it('draws with what was seen already in the browser store', async () => {
    window.localStorage.setItem('12a.notifications.live-seen', JSON.stringify({ [VISIT.id]: VISIT.updatedAt }));
    const { BellWithPanel } = createWebNotifications({
      apiBase: '/api/account',
      messages: CLINIC_MESSAGES,
      transport,
      liveActivities: { messages: CLINIC_LIVE_MESSAGES, useActivities: ({ active }) => (active ? [VISIT] : []) },
    });
    render(<BellWithPanel onNavigate={vi.fn()} />);
    expect(await screen.findByTestId('notifications-bell')).toBeDefined();
  });
});
