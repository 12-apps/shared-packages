// @vitest-environment jsdom
import { cleanup, configure, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CLINIC_MESSAGES } from '../../__tests__/host-copy';

import { createWebNotifications } from '../index';

// The panel and the preferences screen are fetched on demand: a wait covers a module load.
configure({ asyncUtilTimeout: 5_000 });

const PAGES: Record<string, unknown> = {
  '/api/account/notifications/unread-count': { count: 0 },
  '/api/account/notifications?limit=20': { items: [], nextCursor: null },
  '/api/account/notification-preferences': {
    preferences: { consultas: { EMAIL: true, SMS: false, WHATSAPP: false, WEB_PUSH: true } },
    availability: { EMAIL: true, SMS: false, WHATSAPP: true, WEB_PUSH: true },
    categories: ['consultas'],
  },
};

const surface = () =>
  createWebNotifications({
    apiBase: '/api/account',
    messages: CLINIC_MESSAGES,
    transport: {
      get: <T,>(path: string) => (path in PAGES ? Promise.resolve(PAGES[path] as T) : Promise.reject(new Error(`no stub for ${path}`))),
      send: <T,>() => Promise.resolve({ ok: true as const, data: {} as T }),
    },
  });

afterEach(cleanup);

describe('what the web surface keeps for a page', () => {
  it('leaves the bell on the line of the words around it', () => {
    const { BellButton } = surface();
    render(<BellButton onClick={vi.fn()} />);
    expect(window.getComputedStyle(screen.getByTestId('notifications-bell')).display).toBe('inline-flex');
  });

  it('centres the empty glyph with the words under it, not at the start of a row', async () => {
    const { Panel } = surface();
    render(<Panel open onClose={vi.fn()} />);
    const glyph = (await screen.findByTestId('notifications-empty')).querySelector('[data-icon="notifications-bell"]');
    const around = window.getComputedStyle(glyph?.parentElement as Element);
    expect(around.opacity).toBe('0.4');
    expect(around.display).not.toBe('flex');
  });

  it('gives a screen reader the preferences texts as paragraphs', async () => {
    const { page: Page } = surface();
    render(<Page />);
    await screen.findByText(CLINIC_MESSAGES.preferencesTitle);
    const paragraphs = screen.getAllByRole('paragraph').map((node) => node.textContent?.trim());
    expect(paragraphs).toEqual([
      CLINIC_MESSAGES.preferencesLead,
      CLINIC_MESSAGES.devicePushTitle,
      CLINIC_MESSAGES.devicePushIdle,
      CLINIC_MESSAGES.categoryLabels.consultas?.title,
      CLINIC_MESSAGES.categoryLabels.consultas?.description,
      `${CLINIC_MESSAGES.channelLabels.SMS}: ${CLINIC_MESSAGES.channelUnavailableHints.SMS}`,
    ]);
  });
});
