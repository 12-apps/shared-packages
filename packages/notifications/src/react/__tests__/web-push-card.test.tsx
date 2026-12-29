// @vitest-environment jsdom
import { cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CLINIC_MESSAGES } from '../../__tests__/host-copy';
import { createWebNotifications } from '../create-web-notifications';
import type { NotificationsTransport } from '../transport';
import type { WebPushSetupConfig } from '../web-push-setup';

/** The browser's push step, through the page a web host routes to. */
configure({ asyncUtilTimeout: 5_000 });

const ENDPOINT = 'https://push.example/abc';
const PREFERENCES = {
  preferences: { consultas: { EMAIL: true, SMS: false, WHATSAPP: false, WEB_PUSH: true } },
  availability: { EMAIL: true, SMS: false, WHATSAPP: false, WEB_PUSH: true },
  categories: ['consultas'],
};

function transport(registered: boolean): NotificationsTransport {
  return {
    get: <T,>(url: string) =>
      Promise.resolve((url.includes('push-subscriptions') ? { vapidPublicKey: 'AQAB', count: 0, registered } : PREFERENCES) as T),
    send: <T,>() => Promise.resolve({ ok: true as const, data: {} as T }),
  };
}

/** A browser with Web Push, holding a subscription or not, that answers `permission`. */
function browser({ holds, permission }: { holds: boolean; permission: NotificationPermission }) {
  const subscription = { endpoint: ENDPOINT, toJSON: () => ({ endpoint: ENDPOINT, keys: { p256dh: 'p', auth: 'a' } }) };
  const registration = {
    pushManager: {
      getSubscription: () => Promise.resolve(holds ? subscription : null),
      subscribe: () => Promise.resolve(subscription),
    },
  };
  const register = vi.fn(() => Promise.resolve(registration));
  vi.stubGlobal('navigator', {
    ...globalThis.navigator,
    userAgent: 'test',
    serviceWorker: { getRegistration: () => Promise.resolve(registration), register, ready: Promise.resolve(registration) },
  });
  vi.stubGlobal('PushManager', class {});
  vi.stubGlobal('Notification', { requestPermission: () => Promise.resolve(permission) });
  return { register };
}

function mountPage(registered = false, webPush: Partial<WebPushSetupConfig> = {}): void {
  const { page: Page } = createWebNotifications({
    apiBase: '/api/account',
    messages: CLINIC_MESSAGES,
    transport: transport(registered),
    webPush: { swPath: '/host-sw.js', ...webPush },
  });
  render(<Page />);
}

async function pressEnable(): Promise<void> {
  const button = await screen.findByTestId('web-push-enable');
  await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(button);
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('the push step in a browser', () => {
  it('registers the service worker of the host and says it is on', async () => {
    const { register } = browser({ holds: false, permission: 'granted' });
    mountPage();
    await pressEnable();
    expect(await screen.findByText(CLINIC_MESSAGES.devicePushOn)).toBeDefined();
    expect(register).toHaveBeenCalledWith('/host-sw.js');
  });

  it('says the permission was refused', async () => {
    browser({ holds: false, permission: 'denied' });
    mountPage();
    await pressEnable();
    expect(await screen.findByText(CLINIC_MESSAGES.devicePushDenied)).toBeDefined();
  });

  it('never asks the device of a host that also has an app: the browser answers', async () => {
    const { register } = browser({ holds: false, permission: 'granted' });
    const devicePermission = vi.fn(() => Promise.resolve('denied' as const));
    mountPage(false, { devicePermission });
    await pressEnable();
    expect(await screen.findByText(CLINIC_MESSAGES.devicePushOn)).toBeDefined();
    expect(register).toHaveBeenCalledWith('/host-sw.js');
    expect(devicePermission).not.toHaveBeenCalled();
  });

  it('is on at mount only while the server still has this subscription', async () => {
    browser({ holds: true, permission: 'granted' });
    mountPage(true);
    expect(await screen.findByText(CLINIC_MESSAGES.devicePushOn)).toBeDefined();
    cleanup();
    mountPage(false);
    // The words are the same before the server answers: only its answer enables the button.
    await waitFor(() => expect((screen.getByTestId('web-push-enable') as HTMLButtonElement).disabled).toBe(false));
    expect(screen.getByText(CLINIC_MESSAGES.devicePushIdle)).toBeDefined();
  });

  it('offers the step, and says it failed, where the browser has no push', async () => {
    mountPage();
    await pressEnable();
    expect(await screen.findByText(CLINIC_MESSAGES.devicePushFailed)).toBeDefined();
  });
});
