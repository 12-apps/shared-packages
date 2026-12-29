/**
 * Pull down to reload — the reload an installed app took away (12-61).
 *
 * `@12-apps/pwa`'s adoption contract already names the failure this closes:
 * *"on an INSTALLED app 'force-refresh' is advice the user cannot follow"*. The
 * packaged worker fixes as much of that as a worker can (nothing stale is ever
 * pinned); this fixes the rest, by giving the person holding the phone the move
 * every other app on it has.
 *
 * ## It is inert unless the platform actually took the reload away
 *
 * Wrapping the app in this costs nothing on a device that already has a reload,
 * because on those devices nothing mounts: {@link needsPullToRefresh} is false
 * in every browser tab (address bar, and the browser's own overscroll refresh)
 * and false in a Chromium standalone app (which KEEPS that overscroll refresh).
 * It is true on iOS home-screen web apps and nowhere else, and adding a second
 * gesture on top of a working one is how an app reloads twice from one pull.
 *
 * ## Three things it must not break, and how each is prevented
 *
 * The touches belong to `@12-apps/ui`'s `PullRefresh`; this package gives it
 * the arithmetic and the refusals.
 *
 * 1. **Scrolling.** The first {@link PullGeometry.engagePx} of travel are
 *    watched and not consumed: {@link createPullTracker} never claims a finger
 *    moving up or sideways.
 * 2. **Anything in a portal.** The listeners are on the component's own subtree
 *    rather than on `window`, so a drawer or a dialog, which renders into
 *    `document.body`, cannot reach them at all.
 * 3. **Nested scrollers and rails.** {@link pullBlockedBy} walks the ancestors
 *    when a finger lands and stands down for anything already scrolled down, or
 *    marked `data-pull-refresh="off"`.
 *
 * ## On a device
 *
 * The page's own scroller pulls (`Screen`, a vertical `ScrollArea`,
 * `AppFrame.Main`, `InfiniteScroll`) and the platform draws its own spinner, so
 * `geometry` is the web's alone. A device also has no reload to fall back on:
 * without {@link PullToRefreshProps.onRefresh} nothing mounts there.
 */
import { PullRefresh } from "@12-apps/ui/utility/PullRefresh";
import type { JSX, ReactNode } from "react";
import { useCallback, useEffect, useRef, useState } from "react";

import { defaultRefresh } from "../default-refresh";
import type { PullToRefreshMessages } from "../messages";
import {
  createPullTracker,
  DEFAULT_PULL_GEOMETRY,
  documentAtTop,
  pullBlockedBy,
  type PullGeometry,
} from "../pull-gesture";
import { needsPullToRefresh } from "../reload";
import { reportFailure, startRefresh } from "./refresh-runner";

export interface PullToRefreshProps {
  children: ReactNode;
  /** Every string the gesture announces — the HOST's words, no defaults. */
  messages: PullToRefreshMessages;
  /**
   * The host's own gate, ANDed with the platform test. Default `true`.
   *
   * For a product rule ("not on the checkout screen"), never for a platform
   * one — that is what {@link PullToRefreshProps.platform} is.
   */
  enabled?: boolean;
  /**
   * Does this session need the gesture? Default {@link needsPullToRefresh}.
   *
   * Injectable because the platform question has more than one right answer.
   * {@link isInstalledHandheld} turns it on for every installed phone —
   * Android included, where it takes over from Chromium's own refresh rather
   * than doubling it (see `isInstalledHandheld`). An end-to-end test drives a
   * desktop browser that can never satisfy the real test and needs
   * `() => true` to see the thing it is asserting.
   */
  platform?: () => boolean;
  /**
   * What a completed pull does. On the web it defaults to {@link reloadApp} — a
   * real reload, which is the point.
   *
   * REQUIRED for the gesture on a device, which has no reload of its own:
   * without it the gesture does not mount there, the children render as they
   * are, and {@link PullToRefreshProps.onDiagnostic} is told why. Pass the
   * host's own restart (`() => reloadApp({ reload })`) or a refetch.
   *
   * A host with a query cache may prefer to refetch instead: return the
   * promise and the indicator spins until it settles. Note the two are not
   * equivalent — only a reload picks up a new deploy.
   */
  onRefresh?: () => void | Promise<unknown>;
  /** Distance from the top of the viewport the chip descends from. Default 0. */
  offsetTop?: number | string;
  /** Above the app's own fixed chrome. Default 1250 (MUI: drawer 1200, modal 1300). */
  zIndex?: number | string;
  /**
   * How far the pull has to travel, on the web; a device measures its own.
   * Read ONCE, at mount — the tracker is built with it and lives for the mount,
   * so changing it later changes nothing until the component remounts.
   */
  geometry?: PullGeometry;
  /**
   * Told once per mount whether the gesture is live, and told again if its code
   * cannot be loaded, a refresh throws, or `onRefresh` arrives after a mount
   * that needed it. A gesture that declines to exist fails SILENTLY — the app
   * looks perfectly healthy and simply never refreshes — so the decision has to
   * be able to reach the host's own error reporting.
   */
  onDiagnostic?: (message: string, context?: Record<string, unknown>) => void;
}

const MOUNTED = "pwa: pull-to-refresh mounted";

/** A device with no `onRefresh`: a pull would have nothing to run. */
const NOTHING_TO_RUN = "pwa: pull-to-refresh not mounted: a device needs onRefresh";

/** The web's gesture is a chunk of its own, loaded only where the platform needs it. */
const NOT_LOADED = "pwa: pull-to-refresh not loaded";

/**
 * The platform decision, taken on mount and reported once.
 *
 * In an effect rather than during render because `display-mode` and the user
 * agent are browser facts, and a host that ever renders this on a server must
 * agree with itself on the first client render.
 */
function useGestureActive(
  enabled: boolean,
  platform: () => boolean,
  runnable: boolean,
  onDiagnostic: PullToRefreshProps["onDiagnostic"],
): boolean {
  const [active, setActive] = useState(false);
  const reported = useRef<string | null>(null);
  useEffect(() => {
    const supported = platform();
    setActive(enabled && supported && runnable);
    const message = runnable ? MOUNTED : NOTHING_TO_RUN;
    if (reported.current === message) return;
    reported.current = message;
    onDiagnostic?.(message, { enabled, supported });
  }, [enabled, platform, runnable, onDiagnostic]);
  return active;
}

/** The web's refusals. A device asks its own scroller and never calls this. */
const canStart = (target: EventTarget | null, host: HTMLElement): boolean =>
  documentAtTop() && !pullBlockedBy(target, host);

export function PullToRefresh({
  children,
  messages,
  enabled = true,
  platform = needsPullToRefresh,
  onRefresh,
  offsetTop = 0,
  zIndex = 1250,
  geometry = DEFAULT_PULL_GEOMETRY,
  onDiagnostic,
}: PullToRefreshProps): JSX.Element {
  const refresh = onRefresh ?? defaultRefresh;
  const active = useGestureActive(enabled, platform, refresh !== undefined, onDiagnostic);
  const [refreshing, setRefreshing] = useState(false);
  const [initial] = useState(geometry);
  const [tracker] = useState(() => createPullTracker(initial));
  const latest = useRef({ refresh, onDiagnostic });
  latest.current = { refresh, onDiagnostic };
  // One function for the life of the mount: on a device a new one would reach
  // every scroller of the page.
  const start = useCallback(() => startRefresh(latest, setRefreshing), []);
  const notLoaded = (error: unknown): void => reportFailure(onDiagnostic, NOT_LOADED, error);

  return (
    <PullRefresh
      enabled={active}
      refreshing={refreshing}
      onRefresh={start}
      labels={messages}
      tracker={tracker}
      thresholdPx={initial.thresholdPx}
      canStart={canStart}
      offsetTop={offsetTop}
      zIndex={zIndex}
      dataTestId="pull-to-refresh"
      indicatorTestId="pull-to-refresh-indicator"
      onLoadError={notLoaded}
    >
      {children}
    </PullRefresh>
  );
}
