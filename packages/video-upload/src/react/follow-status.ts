// synapsys:override=realtime-no-polling reason="FUT-7764 scope A: a host-agnostic package with no socket must poll the conversion status with back-off"
import { useEffect } from 'react';

import type { WebFailureKind } from './copy';
import type { Ctl } from './control';
import { failureOf, failureOfState } from './failures';
import { POLL_GIVE_UP_MS, POLL_MAX_BAD_ANSWERS, pollDelay } from './poll';
import { statusUrl } from './video-request';
import { EMPTY, readStatus, type VideoAsset, type View } from './view';

/**
 * Follow a conversion. The effect owns the timer, the request and the listeners, and its
 * cleanup (a removal, a new file, an unmount, StrictMode's first mount) stops all three, so
 * a late answer finds `stopped` set and changes nothing.
 */

type StatusData = Extract<ReturnType<typeof readStatus>, { success: true }>['data']['data'];

interface Follow {
  ctl: Ctl;
  key: string;
  control: AbortController;
  started: number;
  stopped: boolean;
  timer: ReturnType<typeof setTimeout> | undefined;
  waitingForTab: boolean;
  attempt: number;
  bad: number;
}

/** Change the view only while it still shows the video this follow is for. */
function onKey(f: Follow, change: (v: View) => View): void {
  const { key } = f;
  f.ctl.setView((v) => (v.asset?.videoKey === key ? change(v) : v));
}

function stop(f: Follow, kind: WebFailureKind, again: View['again']): void {
  f.stopped = true;
  const failure = failureOf(kind, f.ctl.binding.current.messages);
  onKey(f, (v) => ({ ...v, stage: 'failed', failure, again: failure.retryable ? again : null }));
}

function later(f: Follow): void {
  f.timer = setTimeout(() => void tick(f), pollDelay(f.attempt));
  f.attempt += 1;
}

function unsettled(f: Follow): void {
  f.bad += 1;
  if (f.bad >= POLL_MAX_BAD_ANSWERS) stop(f, 'unavailable', 'poll');
  else later(f);
}

/** The status request; a lost connection shows "offline" and tries again later, and answers `null`. */
async function ask(f: Follow): Promise<Response | null> {
  const { fetchImpl, apiBase, credentials, messages } = f.ctl.binding.current;
  try {
    return await (fetchImpl ?? fetch)(statusUrl(apiBase, f.key), {
      credentials,
      signal: f.control.signal,
      headers: { accept: 'application/json' },
    });
  } catch {
    if (f.stopped) return null;
    const failure = failureOf(navigator.onLine === false ? 'offline' : 'network_lost', messages);
    onKey(f, (v) => ({ ...v, failure: { ...failure, retryable: true }, again: 'poll' }));
    later(f);
    return null;
  }
}

async function readJson(response: Response): Promise<unknown> {
  if (!response.ok) return null;
  try {
    return (await response.json()) as unknown;
  } catch {
    return null;
  }
}

function settleReady(f: Follow, durationSeconds: number): void {
  const asset: VideoAsset = { videoKey: f.key, status: 'ready', durationSeconds };
  const ready: View = { ...EMPTY, stage: 'ready', asset };
  onKey(f, () => ready);
  f.ctl.rest.current = ready;
  f.ctl.onChange.current?.(asset);
}

function settleFailed(f: Follow, state: Extract<StatusData, { status: 'failed' }>): void {
  const asset: VideoAsset = {
    videoKey: f.key,
    status: 'failed',
    reason: state.reason,
    ...(state.cause && { cause: state.cause }),
  };
  const failed: View = {
    ...EMPTY,
    stage: 'failed',
    asset,
    failure: failureOfState(state, f.ctl.binding.current.messages),
  };
  onKey(f, () => failed);
  f.ctl.onChange.current?.(asset);
}

function settle(f: Follow, state: StatusData): void {
  if (state.status === 'processing') {
    onKey(f, (v) => (v.failure ? { ...v, failure: null, again: null } : v));
    later(f);
    return;
  }
  f.stopped = true;
  if (state.status === 'ready') settleReady(f, state.durationSeconds);
  else settleFailed(f, state);
}

/** What an answer means; a 401 or a 404 ends the follow, a state is settled, anything else counts as bad. */
async function handle(f: Follow, response: Response): Promise<void> {
  if (response.status === 401) return stop(f, 'session_expired', 'poll');
  if (response.status === 404) return stop(f, 'unavailable', null);
  const body = await readJson(response);
  if (f.stopped) return;
  const parsed = response.ok ? readStatus(f.ctl.binding.current.core, body) : null;
  if (!parsed?.success) return unsettled(f);
  f.bad = 0;
  settle(f, parsed.data.data);
}

async function tick(f: Follow): Promise<void> {
  f.timer = undefined;
  f.waitingForTab = false;
  if (f.stopped) return;
  if (document.visibilityState === 'hidden') {
    f.waitingForTab = true;
    return;
  }
  if (Date.now() - f.started > POLL_GIVE_UP_MS) return stop(f, 'unavailable', 'poll');
  const response = await ask(f);
  if (!response || f.stopped) return;
  await handle(f, response);
}

/** Start following `key`; the returned function stops everything. */
function follow(ctl: Ctl, key: string): () => void {
  const f: Follow = {
    ctl,
    key,
    control: new AbortController(),
    started: Date.now(),
    stopped: false,
    timer: undefined,
    waitingForTab: false,
    attempt: 0,
    bad: 0,
  };
  const onVisible = (): void => {
    if (f.waitingForTab && document.visibilityState === 'visible') void tick(f);
  };
  const onOnline = (): void => {
    if (f.stopped || !f.timer) return;
    clearTimeout(f.timer);
    void tick(f);
  };
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('online', onOnline);
  void tick(f);
  return () => {
    f.stopped = true;
    if (f.timer) clearTimeout(f.timer);
    f.control.abort();
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('online', onOnline);
  };
}

/** Follow the conversion on screen; a new key or a retry (`nonce`) restarts it. */
export function useFollowStatus(ctl: Ctl, view: View, nonce: number): void {
  const key = view.stage === 'processing' ? (view.asset?.videoKey ?? null) : null;
  useEffect(() => {
    if (!key) return undefined;
    return follow(ctl, key);
    // `nonce` only restarts the follow.
  }, [ctl, key, nonce]);
}
