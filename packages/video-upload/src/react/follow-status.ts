// synapsys:override=realtime-no-polling reason="FUT-7764 scope A: a host-agnostic package with no socket must poll the conversion status with back-off"
import { useEffect } from 'react';

import type { WebFailureKind } from './copy';
import { isCurrent, turnOf, type Ctl, type Turn } from './control';
import { failureOf, failureOfState } from './failures';
import { POLL_GIVE_UP_MS, POLL_MAX_BAD_ANSWERS, POLL_MAX_LOST, pollDelay } from './poll';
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
  /** The run and the subject this follow belongs to: any action or subject that retires answers retires it too. */
  turn: Turn;
  /** Milliseconds the tab was visible before `visibleSince`; the give-up counts only these. */
  elapsed: number;
  visibleSince: number | null;
  stopped: boolean;
  timer: ReturnType<typeof setTimeout> | undefined;
  waitingForTab: boolean;
  attempt: number;
  bad: number;
  /** Requests in a row that never got an answer. */
  lost: number;
  /** The lost-answers sentence was shown in this outage: it is not shown again until an answer came in between. */
  told: boolean;
}

/** False once the follow was stopped, any action retired its run, or another subject was committed. */
function live(f: Follow): boolean {
  return !f.stopped && isCurrent(f.ctl, f.turn);
}

function visibleMs(f: Follow): number {
  return f.elapsed + (f.visibleSince === null ? 0 : Date.now() - f.visibleSince);
}

/** Change the view only while it still shows the video this follow is for. */
function onKey(f: Follow, change: (v: View) => View): void {
  const { key } = f;
  f.ctl.setView((v) => (v.asset?.videoKey === key ? change(v) : v));
}

function stop(f: Follow, kind: WebFailureKind, again: View['again']): void {
  if (!live(f)) return;
  f.stopped = true;
  const failure = failureOf(kind, f.ctl.binding.current.messages);
  // nothing failed when the follow gave up on a slow conversion: the video is still converting
  const stage = kind === 'conversion_slow' ? 'processing' : 'failed';
  onKey(f, (v) => ({ ...v, stage, failure, again: failure.retryable ? again : null }));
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

/**
 * The status request. A lost request says nothing to the person: the video is on the server
 * and keeps converting. A long run of them says so, in a sentence true of a conversion, and
 * the follow goes on with its back-off. Answers `null` when there is no response to read.
 */
async function ask(f: Follow): Promise<Response | null> {
  const { fetchImpl, apiBase, credentials, messages } = f.ctl.binding.current;
  try {
    return await (fetchImpl ?? fetch)(statusUrl(apiBase, f.key), {
      credentials,
      signal: f.control.signal,
      headers: { accept: 'application/json' },
    });
  } catch {
    if (!live(f)) return null;
    f.lost += 1;
    if (f.lost >= POLL_MAX_LOST && !f.told) {
      f.told = true;
      const failure = failureOf('status_unreachable', messages);
      onKey(f, (v) => ({ ...v, failure, again: 'poll' }));
    }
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
    if (visibleMs(f) > POLL_GIVE_UP_MS) return stop(f, 'conversion_slow', 'poll');
    onKey(f, (v) => (v.failure ? { ...v, failure: null, again: null } : v));
    later(f);
    return;
  }
  if (!live(f)) return;
  f.stopped = true;
  if (state.status === 'ready') settleReady(f, state.durationSeconds);
  else settleFailed(f, state);
}

/** What an answer means; a 401 or a 404 ends the follow, a state is settled, anything else counts as bad. */
async function handle(f: Follow, response: Response): Promise<void> {
  f.lost = 0;
  f.told = false;
  if (response.status === 401) return stop(f, 'session_expired', 'poll');
  if (response.status === 404) return stop(f, 'video_gone', null);
  const body = await readJson(response);
  if (!live(f)) return;
  const parsed = response.ok ? readStatus(f.ctl.binding.current.core, body) : null;
  if (!parsed?.success) return unsettled(f);
  f.bad = 0;
  settle(f, parsed.data.data);
}

async function tick(f: Follow): Promise<void> {
  f.timer = undefined;
  f.waitingForTab = false;
  if (!live(f)) return;
  if (document.visibilityState === 'hidden') {
    f.waitingForTab = true;
    return;
  }
  const response = await ask(f);
  if (!response || !live(f)) return;
  await handle(f, response);
}

/** Start following `key`; the returned function stops everything. */
function follow(ctl: Ctl, key: string): () => void {
  const f: Follow = {
    ctl,
    key,
    control: new AbortController(),
    turn: turnOf(ctl),
    elapsed: 0,
    visibleSince: document.visibilityState === 'hidden' ? null : Date.now(),
    stopped: false,
    timer: undefined,
    waitingForTab: false,
    attempt: 0,
    bad: 0,
    lost: 0,
    told: false,
  };
  const onVisible = (): void => {
    if (document.visibilityState === 'hidden') {
      if (f.visibleSince !== null) f.elapsed += Date.now() - f.visibleSince;
      f.visibleSince = null;
      return;
    }
    f.visibleSince ??= Date.now();
    if (f.waitingForTab) void tick(f);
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

/** Follow the conversion on screen; a new key, or a new start of the view, restarts it. */
export function useFollowStatus(ctl: Ctl, view: View): void {
  const key = view.stage === 'processing' ? (view.asset?.videoKey ?? null) : null;
  const { start } = view;
  useEffect(() => {
    if (!key) return undefined;
    return follow(ctl, key);
    // `start` only restarts the follow.
  }, [ctl, key, start]);
}
