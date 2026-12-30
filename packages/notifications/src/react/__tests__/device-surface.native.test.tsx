import { act, configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { UiProvider } from '@12-apps/ui/provider';
import { Text } from '@12-apps/ui/typography/Text';
import { PortalHost } from '@12-apps/ui/utility/Portal';
import { StorageProvider, type UiStorage } from '@12-apps/ui/utility/Storage';

import { CLINIC_LIVE_MESSAGES, CLINIC_MESSAGES } from '../../__tests__/host-copy';
import type { LiveActivity } from '../../live';

import { createWebNotifications, type NotificationsWebConfig, type WebNotifications } from '../device';
import type { NotificationsTransport } from '../transport';

/**
 * The published surface on a device, drawn by the native half of `@12-apps/ui`.
 * The lane's DOM has a `document`, which a device has not, so the one question
 * asked of the page answers as it does there.
 */
vi.mock('../page', () => ({ hasPage: () => false }));

// The panel and the preferences screen are fetched on demand: a wait covers a module load.
configure({ asyncUtilTimeout: 5_000 });

const BASE = '/api/account/notifications';
const SEEN_KEY = '12a.notifications.live-seen';
const ROW = {
  id: 'n1',
  type: 'exam.ready',
  category: 'consultas',
  title: 'Resultado pronto',
  body: 'O exame da Nina saiu.',
  link: '/exames/1',
  data: {},
  readAt: null,
  createdAt: '2026-08-13T09:00:00.000Z',
};
const PREFERENCES = {
  preferences: { consultas: { EMAIL: true, SMS: false, WHATSAPP: false, WEB_PUSH: true } },
  availability: { EMAIL: true, SMS: false, WHATSAPP: false, WEB_PUSH: true },
  categories: ['consultas'],
};
const VISIT: LiveActivity = {
  id: 'visit-42',
  kind: 'visit',
  title: 'Consulta em andamento',
  body: 'A Nina já está com a veterinária.',
  link: '/consultas/42',
  steps: [
    { id: 'placed', label: 'Recebido' },
    { id: 'preparing', label: 'Em preparo' },
  ],
  activeStepId: 'preparing',
  updatedAt: '2026-08-13T09:05:00.000Z',
};

type Write = { path: string; body: unknown };

function transport(writes: Write[]): NotificationsTransport {
  const pages: Record<string, unknown> = {
    [`${BASE}/unread-count`]: { count: 1 },
    [`${BASE}?limit=20`]: { items: [ROW], nextCursor: null },
    '/api/account/notification-preferences': PREFERENCES,
  };
  return {
    get: <T,>(path: string) => (path in pages ? Promise.resolve(pages[path] as T) : Promise.reject(new Error(`no stub for ${path}`))),
    send: <T,>(path: string, _method: string, body?: unknown) => {
      writes.push({ path, body });
      return Promise.resolve({ ok: true as const, data: {} as T });
    },
  };
}

function memory(): UiStorage & { kept: Map<string, string> } {
  const kept = new Map<string, string>();
  return {
    kept,
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => void kept.set(key, value),
    removeItem: (key) => void kept.delete(key),
  };
}

function surface(config: Partial<NotificationsWebConfig> = {}): WebNotifications & { writes: Write[] } {
  const writes: Write[] = [];
  return { ...createWebNotifications({ apiBase: '/api/account', messages: CLINIC_MESSAGES, transport: transport(writes), ...config }), writes };
}

function mount(node: ReactNode, storage: UiStorage = memory()) {
  return render(
    <UiProvider>
      <StorageProvider binding={storage}>
        <PortalHost>{node}</PortalHost>
      </StorageProvider>
    </UiProvider>,
  );
}

const live = (extra = {}): Partial<NotificationsWebConfig> => ({
  liveActivities: { messages: CLINIC_LIVE_MESSAGES, useActivities: ({ active }) => (active ? [VISIT] : []), ...extra },
});

beforeEach(() => {
  globalThis.localStorage.clear();
});

describe('the bell and its panel on a device', () => {
  it('counts what is unread, opens the panel and follows a row', async () => {
    const { BellWithPanel, writes: sent } = surface();
    const onNavigate = vi.fn();
    mount(<BellWithPanel onNavigate={onNavigate} />);

    const bell = await screen.findByLabelText('Abrir avisos (1 não lidos)');
    fireEvent.click(bell);

    fireEvent.click(await screen.findByLabelText('Resultado pronto (não lido)'));
    expect(onNavigate).toHaveBeenCalledWith('/exames/1');
    await waitFor(() => expect(sent.map(({ body }) => body)).toContainEqual({ ids: ['n1'] }));
  });

  it('puts the host controls beside the row link', async () => {
    const { Panel } = surface({ renderActions: () => <Text testID="host-control">Confirmar</Text> });
    mount(<Panel open onClose={vi.fn()} />);
    const slot = await screen.findByTestId('notification-actions-n1');
    expect(slot.contains(screen.getByTestId('host-control'))).toBe(true);
    expect(screen.getByLabelText('Resultado pronto (não lido)').contains(slot)).toBe(false);
  });
});

describe('a live card on a device', () => {
  it('opens its subject, and hides the lane from the reader', async () => {
    const { Panel } = surface(live());
    const onNavigate = vi.fn();
    mount(<Panel open onClose={vi.fn()} onNavigate={onNavigate} />);
    fireEvent.click(await screen.findByTestId('live-activity-open-visit-42'));
    expect(onNavigate).toHaveBeenCalledWith('/consultas/42');
    expect(screen.getByTestId('live-activity-steps-visit-42').closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it('keeps the host body in the reading order, where no link can describe it', async () => {
    const { Panel } = surface(live({ renderCard: () => <Text testID="host-body">Sala 2</Text> }));
    mount(<Panel open onClose={vi.fn()} onNavigate={vi.fn()} />);
    expect((await screen.findByTestId('host-body')).closest('[aria-hidden="true"]')).toBeNull();
    expect(screen.getByTestId('live-activity-open-visit-42')).toBeDefined();
  });

  it('draws the bell over a store that already holds what was seen', async () => {
    const { BellWithPanel } = surface(live());
    const storage = memory();
    storage.setItem(SEEN_KEY, JSON.stringify({ 'visit-42': VISIT.updatedAt }));
    mount(<BellWithPanel onNavigate={vi.fn()} />, storage);
    expect(await screen.findByTestId('notifications-bell')).toBeDefined();
  });

  it('remembers what was seen in the store the host bound, not in the browser', async () => {
    const { Panel } = surface(live());
    const storage = memory();
    mount(<Panel open onClose={vi.fn()} />, storage);
    await waitFor(() => expect(storage.kept.get(SEEN_KEY)).toBe(JSON.stringify({ 'visit-42': VISIT.updatedAt })));
    expect(globalThis.localStorage.getItem(SEEN_KEY)).toBeNull();
  });
});

/**
 * The button, once the card has read what the device says. react-native-web hands
 * a Pressable its new press handler in an effect that runs after the attribute
 * changes: a click in between is refused, so the pending effects run first.
 */
async function readyToEnable(): Promise<HTMLElement> {
  const button = await screen.findByTestId('web-push-enable');
  await waitFor(() => expect(button.getAttribute('aria-disabled')).not.toBe('true'));
  await act(async () => {});
  return button;
}

describe('the push card on a device', () => {
  it('is not drawn when the host hands in no permission', async () => {
    const { page: Page } = surface();
    mount(<Page />);
    await screen.findByText(CLINIC_MESSAGES.preferencesTitle);
    expect(screen.queryAllByTestId('web-push-device-setup')).toHaveLength(0);
  });

  it('reads the host permission at mount and asks for it at the press', async () => {
    const devicePermission = vi.fn(({ ask }: { ask: boolean }) => Promise.resolve(ask ? ('granted' as const) : ('undetermined' as const)));
    const { page: Page } = surface({ webPush: { devicePermission } });
    mount(<Page />);
    const enable = await readyToEnable();
    expect(screen.getByText(CLINIC_MESSAGES.devicePushIdle)).toBeDefined();
    expect(devicePermission.mock.calls).toEqual([[{ ask: false }]]);

    fireEvent.click(enable);
    expect(await screen.findByText(CLINIC_MESSAGES.devicePushOn)).toBeDefined();
    expect(devicePermission.mock.calls).toEqual([[{ ask: false }], [{ ask: true }]]);
    await waitFor(() => expect(screen.queryAllByTestId('web-push-enable')).toHaveLength(0));
  });

  it.each([
    ['denied', () => Promise.resolve('denied' as const), CLINIC_MESSAGES.devicePushDenied],
    ['a refusal to answer', () => Promise.reject(new Error('no module')), CLINIC_MESSAGES.devicePushFailed],
  ])('says so on %s', async (_name, answer, sentence) => {
    const devicePermission = ({ ask }: { ask: boolean }) => (ask ? answer() : Promise.resolve('undetermined' as const));
    const { page: Page } = surface({ webPush: { devicePermission } });
    mount(<Page />);
    fireEvent.click(await readyToEnable());
    expect(await screen.findByText(sentence)).toBeDefined();
  });
});
