/**
 * The surface both factories return, whatever the platform: one store, one copy
 * table, and the pieces bound to them.
 *
 * What differs by platform is only the push a reader can be offered, so it is
 * the one thing a factory hands in, inside the page it passes. This file and
 * all it reaches run on a device as they run in a browser.
 */
import { useState, type ComponentType, type JSX } from 'react';

import { messagesOf, type NotificationMessages } from '../messages';

import { createNotificationsApiClient, type NotificationsApiClient } from './api';
import { useInboxBellBadge, useLiveBellBadge } from './bell-badge';
import type { BellBinding, BellButtonProps } from './bell-button';
import type { NotificationsWebConfig, WebNotifications } from './create-web-notifications';
import { useUnreadCount } from './hooks';
import { createInboxStore } from './inbox-state';
import { createLiveSeenStore } from './live-seen';
import { lazyNotificationsPanel } from './panel-lazy';
import type { PreferencesScreenProps } from './preferences-screen';
import { httpNotificationsTransport } from './transport';
import type { WebPushSetupConfig } from './web-push-setup';

/** What every piece of one surface shares, built once per factory call. */
export interface SurfaceParts extends BellBinding {
  api: NotificationsApiClient;
  messages: NotificationMessages;
  webPush: WebPushSetupConfig;
}

export function surfaceParts(config: NotificationsWebConfig): SurfaceParts {
  const messages = messagesOf(config);
  const api = createNotificationsApiClient(
    config.apiBase,
    config.transport ?? httpNotificationsTransport(messages.operationFailed),
  );
  return {
    api,
    messages,
    store: createInboxStore(api),
    webPush: config.webPush ?? {},
    signal: {
      ...(config.subscribe ? { subscribe: config.subscribe } : {}),
      ...(config.useSignal ? { useSignal: config.useSignal } : {}),
    },
    // One store per factory, shared by the bell that READS it and the panel that
    // WRITES it — the same arrangement as the inbox store above, and for the same
    // reason: two independent copies would disagree about what the reader saw.
    seen: createLiveSeenStore(),
    live: config.liveActivities,
  };
}

/**
 * The two badge hooks, bound to this factory's store.
 *
 * `useBellBadge` is chosen ONCE here, the same way the bell is and for the same
 * reason: `live.useActivities` is a hook, so which implementation runs must not
 * be a per-render decision.
 */
function bindBadgeHooks({
  store,
  signal,
  seen,
  live,
}: SurfaceParts): Pick<WebNotifications, 'useUnreadCount' | 'useBellBadge'> {
  return {
    useUnreadCount: (options = {}) => useUnreadCount(store, { ...options, ...signal }),
    useBellBadge: live
      ? (options = {}) => useLiveBellBadge(store, live, seen, { ...options, ...signal })
      : (options = {}) => useInboxBellBadge(store, { ...options, ...signal }),
  };
}

export function composeSurface(
  config: NotificationsWebConfig,
  parts: SurfaceParts,
  Bell: ComponentType<BellButtonProps>,
  page: ComponentType<PreferencesScreenProps>,
): WebNotifications {
  const { api, messages, store, live, seen } = parts;
  const Panel = lazyNotificationsPanel({
    store,
    messages,
    ...(live ? { live, liveSeen: seen } : {}),
    ...(config.renderActions ? { renderActions: config.renderActions } : {}),
  });

  function BellWithPanel({
    enabled = true,
    onNavigate,
  }: {
    enabled?: boolean;
    onNavigate?: (link: string) => void;
  }): JSX.Element {
    const [open, setOpen] = useState(false);
    return (
      <>
        <Bell enabled={enabled} onClick={() => setOpen(true)} />
        <Panel
          open={open}
          onClose={() => setOpen(false)}
          {...(onNavigate ? { onNavigate } : {})}
        />
      </>
    );
  }

  return {
    page,
    BellButton: Bell,
    Panel,
    BellWithPanel,
    ...bindBadgeHooks(parts),
    store,
    api,
    messages,
  };
}
