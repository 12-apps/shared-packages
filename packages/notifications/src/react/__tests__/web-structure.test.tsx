// @vitest-environment jsdom
import { cleanup, configure, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { MESSAGES as ATTENTION_MESSAGES, NOW, bell, registry, sample, views } from '../../attention/__tests__/attention-fixture';
import { AttentionHost, createAttentionPreferences } from '../../attention/react';
import { CLINIC_LIVE_MESSAGES, CLINIC_MESSAGES } from '../../__tests__/host-copy';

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

const surface = (pages: Record<string, unknown> = PAGES, extra: Pick<Parameters<typeof createWebNotifications>[0], 'renderActions' | 'liveActivities'> = {}) =>
  createWebNotifications({
    ...extra,
    apiBase: '/api/account',
    messages: CLINIC_MESSAGES,
    transport: {
      get: <T,>(path: string) => (path in pages ? Promise.resolve(pages[path] as T) : Promise.reject(new Error(`no stub for ${path}`))),
      send: <T,>() => Promise.resolve({ ok: true as const, data: {} as T }),
    },
  });

const wrapOf = (words: Element | null | undefined) => window.getComputedStyle(words as Element).getPropertyValue('overflow-wrap');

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

  it('breaks a word longer than the row in a title and in a body, so the panel never scrolls sideways', async () => {
    const title = 'Exame-Laboratorial-Hematologico-Completo-2026-08-13-000123456789';
    const body = 'https://clinica.example/exames/000123456789000123456789000123456789';
    const item = { id: 'n1', category: 'consultas', title, body, link: null, data: {}, readAt: null, createdAt: '2026-08-13T09:00:00.000Z' };
    const { Panel } = surface({ ...PAGES, '/api/account/notifications?limit=20': { items: [item], nextCursor: null } });
    render(<Panel open onClose={vi.fn()} />);
    const wrap = (words: Element) => window.getComputedStyle(words).getPropertyValue('overflow-wrap');
    expect(wrap(await screen.findByText(title))).toBe('anywhere');
    expect(wrap(screen.getByText(body))).toBe('anywhere');
  });

  it('breaks a word longer than the card in the title and in the body of a live card', async () => {
    const activity = { id: 'exam', kind: 'exam', title: 'ExameLaboratorialHematologico000123456789', body: 'Protocolo000123456789000123456789', link: null, steps: [], activeStepId: null, updatedAt: '2026-08-13T09:00:00.000Z' };
    const { Panel } = surface(PAGES, { liveActivities: { messages: CLINIC_LIVE_MESSAGES, useActivities: () => [activity] } });
    render(<Panel open onClose={vi.fn()} />);
    expect(wrapOf(await screen.findByText(activity.title))).toBe('anywhere');
    expect(wrapOf(screen.getByText(activity.body))).toBe('anywhere');
  });

  it('breaks a word longer than the card in the title and in the description of a preference', async () => {
    const { page: Page } = surface();
    render(<Page />);
    const { title, description } = CLINIC_MESSAGES.categoryLabels.consultas as { title: string; description: string };
    expect(wrapOf(await screen.findByText(title))).toBe('anywhere');
    expect(wrapOf(screen.getByText(description))).toBe('anywhere');
  });

  it('breaks a word longer than the row in the list of what else waits', async () => {
    const preferences = createAttentionPreferences({ storageKey: 'attention-long-words' });
    render(<AttentionHost registry={registry} views={views} items={[sample('7', 25), bell('12', 7), bell('3', 1)]} now={NOW} messages={ATTENTION_MESSAGES} preferences={preferences} />);
    fireEvent.click(screen.getByTestId('attention-others'));
    const row = await screen.findByTestId('attention-others-12');
    expect(wrapOf(row.querySelector('strong')?.parentElement)).toBe('anywhere');
  });

  it('holds the controls a host puts on a row to the 40 px floor while their slot is 600 px or less', async () => {
    const item = { id: 'n2', category: 'consultas', title: 'Consulta', body: '', link: null, data: {}, readAt: null, createdAt: '2026-08-13T09:00:00.000Z' };
    const pages = { ...PAGES, '/api/account/notifications?limit=20': { items: [item], nextCursor: null } };
    const { Panel } = surface(pages, { renderActions: () => <button type="button">Confirmar</button> });
    render(<Panel open onClose={vi.fn()} />);
    const slot = await screen.findByTestId('notification-actions-n2');
    const css = [...document.head.querySelectorAll('style')].flatMap((tag) => [tag.textContent ?? '', ...[...(tag.sheet?.cssRules ?? [])].map((rule) => rule.cssText)]).join('');
    const floors = css.split('@container').filter((rule) => [...slot.classList].some((name) => rule.includes(`.${name} button`)));
    expect(floors.join('')).toMatch(/\(width < 601px\)\s*\{[^{]*\{\s*min-height:\s*40px;\s*min-width:\s*40px;/u);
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
