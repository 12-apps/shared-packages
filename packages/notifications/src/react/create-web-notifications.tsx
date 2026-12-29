import type { ComponentType } from 'react';

import type { NotificationMessages } from '../messages';

import type { NotificationsApiClient } from './api';
import type { BellBadge } from './bell-badge';
import { bindBell, type BellButtonProps } from './bell-button';
import type { NotificationsSignalHook, NotificationsSubscribe } from './hooks';
import type { InboxStore } from './inbox-state';
import type { LiveActivitiesConfig } from './live-config';
import { lazyPreferencesPage } from './page-lazy';
import type { NotificationsPanelProps } from './panel';
import type { PreferencesScreenProps } from './preferences-screen';
import type { NotificationActionsRenderer } from './row-actions';
import { composeSurface, surfaceParts } from './surface';
import type { NotificationsTransport } from './transport';
import type { WebPushSetupConfig } from './web-push-setup';

/**
 * The one thing this package exposes to a FRONTEND host (12-15).
 *
 * Everything the notification centre IS — the bell with its live badge, the
 * slide-over inbox with its optimistic mark-read / delete / mark-all and its
 * cursor pager, the preferences matrix with its availability hints and the
 * per-browser push enable step, and every wire call between them — lives inside
 * this package. The host names where the API is mounted, and that is the whole
 * wiring.
 *
 * `page` is the standalone surface (the preferences screen), which is the one
 * thing a host routes to. The bell and the panel are a PAIR a host drops into
 * its own chrome, and they share one store, so a read in the panel moves the
 * badge in the same tick.
 */

export interface NotificationsWebConfig {
  /** The account mount the routes live under, e.g. `/api/account`. */
  apiBase: string;
  /** How the surface reaches its data. Default: same-origin fetch. */
  transport?: NotificationsTransport;
  /** User-facing copy overrides (pt-BR product copy by default). */
  messages: NotificationMessages;
  /**
   * How the surface learns an inbox changed without asking — the host's message
   * bus. Without it the badge keeps its 60 s poll, which is the standing
   * contract rather than a fallback: a dropped event must cost latency, never
   * correctness.
   */
  subscribe?: NotificationsSubscribe;
  /**
   * The same wiring as a HOOK, for a host whose realtime connection lives in
   * React context — see `NotificationsSignalHook`. `subscribe` is read at
   * factory time, which such a host cannot reach.
   */
  useSignal?: NotificationsSignalHook;
  /** The browser push enable step's host seams (SW path, platform hint). */
  webPush?: WebPushSetupConfig;
  /**
   * LIVE ACTIVITIES — the ongoing-state entries pinned above the inbox list.
   *
   * Opt-in, and absent means absent: a host that passes nothing gets the panel
   * it had, with no section, no heading and no reserved space. See
   * `./live-config` for the two things a host has to supply (where they come
   * from, and what the section says) and `../live` for what one IS.
   */
  liveActivities?: LiveActivitiesConfig;
  /**
   * The host's own CONTROLS on an inbox row (accept / decline, snooze, ...), or
   * `null`/`undefined` from the renderer for a row that has none.
   *
   * Absent means absent: a host that passes nothing gets exactly the rows it
   * had. The controls are drawn beside the row's link, never inside it. See
   * `./row-actions` for the contract and `ADOPTING.md` > *Actions on a row*.
   */
  renderActions?: NotificationActionsRenderer;
}

export interface WebNotifications {
  /**
   * The routed surface: the preferences screen.
   *
   * Loaded on demand — see `page-lazy.tsx`. A host that mounts only the bell and
   * the panel never downloads it, and a host that routes to it fetches it while
   * entering that route.
   */
  page: ComponentType<PreferencesScreenProps>;
  /** The bell, already bound to the shared store. */
  BellButton: ComponentType<BellButtonProps>;
  /**
   * The inbox slide-over, sharing that store.
   *
   * Loaded the first time it is opened — see `panel-lazy.tsx`. Until then a
   * host's chrome carries the bell and nothing else.
   */
  Panel: ComponentType<NotificationsPanelProps>;
  /**
   * Bell + panel as ONE element, for a host that just wants the feature in its
   * header and does not want to own the open/closed state.
   */
  BellWithPanel: ComponentType<{
    enabled?: boolean;
    onNavigate?: (link: string) => void;
  }>;
  /**
   * The unread INBOX count.
   *
   * For a host with its own trigger chrome only when that host configured no
   * live activities — otherwise it is a bell that ignores everything happening
   * right now, and `useBellBadge` below is the door. Still the right hook for
   * anything that genuinely wants "how many unread rows".
   */
  useUnreadCount: (options?: BadgeHookOptions) => number;
  /**
   * The badge's NUMBER AND TONE, for a host with its own trigger chrome.
   *
   * What `useUnreadCount` should have been for a host that also configured live
   * activities, and the reason it is a second door rather than a change to that
   * one: a count alone cannot express a bell, because a live entry is present
   * without being news (see `./bell-badge`). A host that renders
   * `useUnreadCount` in its own chrome gets a badge that ignores everything
   * happening right now — which is not a subtle wrongness, it is the pinned
   * pedido on screen going uncounted.
   *
   * Identical to what this package's own `BellButton` draws, because it is the
   * hook that bell uses. Without live activities configured it is
   * `useUnreadCount` plus `hasNew: count > 0`.
   */
  useBellBadge: (options?: BadgeHookOptions) => BellBadge;
  /** The shared client state, for host glue. */
  store: InboxStore;
  /** The bound wire client. */
  api: NotificationsApiClient;
  /** The copy in force, so a host's own chrome can reuse a sentence. */
  messages: NotificationMessages;
}

/**
 * What a host passes either badge hook: whether to run at all, and — for a host
 * that holds its own realtime connection — whether that connection is up
 * (`BadgeSyncOptions.live`).
 */
export interface BadgeHookOptions {
  enabled?: boolean;
  live?: boolean;
}

/**
 * The browser's factory: the page brings the browser's Web Push client, loaded
 * with it. `device.ts` is the entry of a React Native app, which has none.
 */
export function createWebNotifications(config: NotificationsWebConfig): WebNotifications {
  const parts = surfaceParts(config);
  return composeSurface(
    config,
    parts,
    bindBell(parts),
    lazyPreferencesPage(parts, () => import('./web-push-client')),
  );
}
