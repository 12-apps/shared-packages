// synapsys:override=realtime-no-polling reason="FUT-7764 scope A: a host-agnostic package with no socket must poll the conversion status with back-off"
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

import { useFilePicker } from '@12-apps/ui/form/FilePicker';

import type { VideoUploadCore } from '../core';
import { VIDEO_CONTENT_TYPES, VIDEO_SNIFF_BYTES, type VideoContainer } from '../formats';
import type { VideoStatus } from '../lifecycle';
import { VIDEO_FAILURE_CAUSES, VIDEO_UPLOAD_PROBLEMS, type VideoFailureReason } from '../problems';
import type { WebFailureKind, WebVideoUploadMessages } from './copy';
import { failureOf, failureOfState, problemOf, type WebVideoFailure } from './failures';
import { readHead } from './read-head';
import { POLL_GIVE_UP_MS, POLL_MAX_BAD_ANSWERS, pollDelay } from './poll';
import { sendVideo, statusUrl, uploadUrl, type VideoSend, type VideoSendOutcome } from './video-request';

/**
 * Sending a video from the browser and following it until it plays.
 *
 * One hook, bound to a host's config by `createWebVideoUpload`. It checks the file in the
 * browser with the SAME core the server uses (size, then the format read from the bytes,
 * never the declared type), sends the raw bytes in one POST with progress, then asks the
 * status with a back-off until it is `ready` or `failed`.
 *
 * The server is the authority on everything: the checks here only save a person a round
 * trip, and the duration a browser can read from a file is never used to refuse it.
 */

/** Where a video is, for a screen. */
export type VideoPhase = 'empty' | 'sending' | 'converting' | 'ready' | 'failed' | 'offline';

/**
 * A video as the host keeps it: its key and, when it has one, the state the host saved.
 * The host passes it back when the screen reopens, so a conversion still running is followed
 * again, and passes nothing for "no video".
 */
export interface VideoAsset {
  videoKey: string;
  /** Absent reads as `processing`: the first status read says which it is. */
  status?: VideoStatus;
  /** Seconds, once `ready`. */
  durationSeconds?: number;
  /** Why, once `failed`. */
  reason?: VideoFailureReason;
  /** The more exact why, when the host stores it. An unknown one is read as the generic reason. */
  cause?: string;
}

/** What the host passes the hook. */
export interface UseVideoUploadOptions {
  /** The video the host holds, or none. Read when the screen opens and whenever its key changes. */
  asset?: VideoAsset | null;
  /** The host's save: called with the asset when it is accepted, settles or fails, and with `null` when removed. */
  onChange?: (asset: VideoAsset | null) => void;
}

/** What the hook gives a screen. */
export interface VideoUploadState {
  phase: VideoPhase;
  /** Fraction of the bytes sent, 0 to 1, while `sending`; `null` when the browser cannot tell. */
  progress: number | null;
  asset: VideoAsset | null;
  /** The poster's URL once the video is `ready` and the host gave `mediaUrl`; else `null` (the tile draws a neutral ground). */
  posterUrl: string | null;
  /** Why it failed, with `retryable` true only when a retry can do something. */
  failure: WebVideoFailure | null;
  /** The file picker's `accept`, from the same allowlist as the server. */
  accept: string;
  /** Check, send and follow `file`. A second file while one is sending replaces it. */
  pick: (file: File) => void;
  /** Do again what failed: send the same file, or ask the status again. */
  retry: () => void;
  /** Stop sending, with no failure shown. The server's copy of the bytes, if any, is its sweep's. */
  abort: () => void;
  /** Forget the video: stops everything, and a late answer never brings it back. The host is told. */
  remove: () => void;
  /** Hide a failure and return to what was there before the pick. */
  dismissFailure: () => void;
  /** Open the file picker. Call it from a press: a browser refuses one opened later. */
  openPicker: () => void;
  /** The tile renders the hidden input with this ref; a host that never renders the tile cannot open the picker. */
  pickerRef: RefObject<HTMLInputElement | null>;
}

/** What `createWebVideoUpload` binds. */
export interface VideoUploadBinding {
  apiBase: string;
  core: VideoUploadCore;
  messages: WebVideoUploadMessages;
  mediaUrl?: (key: string) => string;
  fetchImpl?: typeof fetch;
  xhrFactory?: () => XMLHttpRequest;
  credentials: 'include' | 'same-origin';
}

type Stage = 'empty' | 'sending' | 'processing' | 'ready' | 'failed';

interface View {
  stage: Stage;
  fraction: number | null;
  asset: VideoAsset | null;
  failure: WebVideoFailure | null;
  /** What `retry()` does: send the file again, ask the status again, or nothing. */
  again: 'send' | 'poll' | null;
}

const EMPTY: View = { stage: 'empty', fraction: null, asset: null, failure: null, again: null };

/** The extension a file of each container carries, as a picker hint (a file with no type still shows). */
const EXTENSIONS: Readonly<Record<VideoContainer, string>> = {
  mp4: '.mp4',
  mov: '.mov',
  webm: '.webm',
  matroska: '.mkv',
};

const ACCEPT = [...Object.values(VIDEO_CONTENT_TYPES), ...Object.values(EXTENSIONS)].join(',');

/** The status body parsed, with a cause this version does not know removed first. */
function readStatus(core: VideoUploadCore, body: unknown) {
  const data = (body as { data?: Record<string, unknown> } | null)?.data;
  if (data && 'cause' in data && !(VIDEO_FAILURE_CAUSES as readonly unknown[]).includes(data.cause)) {
    const rest = Object.fromEntries(Object.entries(data).filter(([key]) => key !== 'cause'));
    return core.schemas.statusRead.safeParse({ ...(body as object), data: rest });
  }
  return core.schemas.statusRead.safeParse(body);
}

function viewOf(asset: VideoAsset | null | undefined, messages: WebVideoUploadMessages): View {
  if (!asset) return EMPTY;
  if (asset.status === 'ready') return { ...EMPTY, stage: 'ready', asset };
  if (asset.status === 'failed') {
    const failure = failureOfState({ reason: asset.reason ?? 'conversion_failed', cause: asset.cause }, messages);
    return { ...EMPTY, stage: 'failed', asset, failure };
  }
  return { ...EMPTY, stage: 'processing', asset };
}

function phaseOf(view: View): VideoPhase {
  const kind = view.failure?.kind;
  if (kind === 'offline' || kind === 'network_lost') return 'offline';
  return view.stage === 'processing' ? 'converting' : view.stage;
}

export function useBoundVideoUpload(binding: VideoUploadBinding, options: UseVideoUploadOptions = {}): VideoUploadState {
  const { core } = binding;
  const [view, setView] = useState<View>(() => viewOf(options.asset, binding.messages));
  const [nonce, setNonce] = useState(0);
  const { inputRef, open } = useFilePicker();

  const viewRef = useRef(view);
  viewRef.current = view;
  const restRef = useRef<View>(view.stage === 'ready' ? view : EMPTY);
  const runRef = useRef(0);
  const sendRef = useRef<VideoSend | null>(null);
  const fileRef = useRef<File | null>(null);
  const mountedRef = useRef(false);
  const bindingRef = useRef(binding);
  bindingRef.current = binding;
  const onChangeRef = useRef(options.onChange);
  onChangeRef.current = options.onChange;

  // The mounted flag is set in the effect, not at render, so StrictMode's mount, unmount,
  // mount leaves it true. A send still running at a real unmount is aborted: a server that
  // already has the bytes goes on converting, and its sweep reclaims what no row points to.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      runRef.current += 1;
      sendRef.current?.abort();
      sendRef.current = null;
    };
  }, []);

  // The host's asset, when its key is not the one on screen (a reopened screen, another product).
  const hostKey = options.asset?.videoKey ?? null;
  useEffect(() => {
    const current = viewRef.current;
    if (current.stage === 'sending' || (current.asset?.videoKey ?? null) === hostKey) return;
    runRef.current += 1;
    sendRef.current?.abort();
    sendRef.current = null;
    const next = viewOf(options.asset, bindingRef.current.messages);
    restRef.current = next.stage === 'ready' ? next : EMPTY;
    setView(next);
    // `options.asset` is read for its key only.
  }, [hostKey]);

  const fail = useCallback((run: number, kind: WebFailureKind, again: View['again']): void => {
    if (!mountedRef.current || runRef.current !== run) return;
    const failure = failureOf(kind, bindingRef.current.messages);
    setView({ stage: 'failed', fraction: null, asset: null, failure, again: failure.retryable ? again : null });
  }, []);

  const accepted = useCallback(
    (run: number, outcome: Extract<VideoSendOutcome, { kind: 'response' }>): void => {
      if (outcome.status >= 200 && outcome.status < 300) {
        const parsed = bindingRef.current.core.schemas.uploadAccepted.safeParse(outcome.body);
        if (!parsed.success) return fail(run, 'unavailable', 'send');
        const asset: VideoAsset = { videoKey: parsed.data.data.videoKey, status: 'processing' };
        setView({ stage: 'processing', fraction: null, asset, failure: null, again: null });
        restRef.current = EMPTY;
        onChangeRef.current?.(asset);
        return;
      }
      if (outcome.status === 401) return fail(run, 'session_expired', 'send');
      return fail(run, problemOf(outcome.body, VIDEO_UPLOAD_PROBLEMS) ?? 'unavailable', 'send');
    },
    [fail],
  );

  const start = useCallback(
    async (file: File, run: number): Promise<void> => {
      const { core: bound, apiBase, credentials, xhrFactory } = bindingRef.current;
      const alive = (): boolean => mountedRef.current && runRef.current === run;
      // The size first: it needs no read, so a 60 MB file is refused before anything else happens.
      if (!(file.size <= bound.limits.maxBytes)) return fail(run, 'too_large', null);
      let head: Uint8Array;
      try {
        head = await readHead(file, VIDEO_SNIFF_BYTES);
      } catch {
        return fail(run, 'unreadable_file', null);
      }
      if (!alive()) return;
      const check = bound.checkUpload({ head, byteLength: file.size });
      if (!check.ok) return fail(run, check.problem, null);
      const send = sendVideo(xhrFactory ? xhrFactory() : new XMLHttpRequest(), uploadUrl(apiBase), file, check.video.contentType, {
        withCredentials: credentials === 'include',
        onProgress: (loaded, total) => {
          if (!alive()) return;
          const fraction = total > 0 ? Math.min(1, loaded / total) : null;
          setView((v) => (v.stage === 'sending' ? { ...v, fraction } : v));
        },
      });
      sendRef.current = send;
      const outcome = await send.outcome;
      if (sendRef.current === send) sendRef.current = null;
      if (!alive() || outcome.kind === 'aborted') return;
      if (outcome.kind === 'transport') {
        const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
        return fail(run, offline ? 'offline' : 'network_lost', 'send');
      }
      accepted(run, outcome);
    },
    [accepted, fail],
  );

  const pick = useCallback(
    (file: File): void => {
      const current = viewRef.current;
      runRef.current += 1;
      const run = runRef.current;
      sendRef.current?.abort();
      sendRef.current = null;
      if (current.stage === 'empty' || current.stage === 'ready') restRef.current = current;
      fileRef.current = file;
      setView({ stage: 'sending', fraction: 0, asset: null, failure: null, again: null });
      void start(file, run);
    },
    [start],
  );

  const retry = useCallback((): void => {
    const current = viewRef.current;
    if (current.again === 'send' && fileRef.current) {
      pick(fileRef.current);
    } else if (current.again === 'poll' && current.asset) {
      setView({ ...current, stage: 'processing', failure: null, again: null });
      setNonce((n) => n + 1);
    }
  }, [pick]);

  const abort = useCallback((): void => {
    runRef.current += 1;
    sendRef.current?.abort();
    sendRef.current = null;
    setView(restRef.current);
  }, []);

  const remove = useCallback((): void => {
    const had = viewRef.current.asset ?? restRef.current.asset;
    runRef.current += 1;
    sendRef.current?.abort();
    sendRef.current = null;
    fileRef.current = null;
    restRef.current = EMPTY;
    setView(EMPTY);
    if (had) onChangeRef.current?.(null);
  }, []);

  const dismissFailure = useCallback((): void => {
    runRef.current += 1;
    fileRef.current = null;
    setView(restRef.current);
  }, []);

  // Follow a conversion. The effect owns the timer, the request and the listeners, and its
  // cleanup (a removal, a new file, an unmount, StrictMode's first mount) stops all three, so
  // a late answer finds `stopped` set and changes nothing.
  const processingKey = view.stage === 'processing' ? (view.asset?.videoKey ?? null) : null;
  useEffect(() => {
    if (!processingKey) return undefined;
    const control = new AbortController();
    const started = Date.now();
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let waitingForTab = false;
    let attempt = 0;
    let bad = 0;

    const onKey = (change: (v: View) => View): void => {
      setView((v) => (v.asset?.videoKey === processingKey ? change(v) : v));
    };
    const stop = (kind: WebFailureKind, again: View['again']): void => {
      stopped = true;
      const failure = failureOf(kind, bindingRef.current.messages);
      onKey((v) => ({ ...v, stage: 'failed', failure, again: failure.retryable ? again : null }));
    };
    const later = (): void => {
      timer = setTimeout(() => void tick(), pollDelay(attempt));
      attempt += 1;
    };
    const unsettled = (): void => {
      bad += 1;
      if (bad >= POLL_MAX_BAD_ANSWERS) stop('unavailable', 'poll');
      else later();
    };
    const tick = async (): Promise<void> => {
      timer = undefined;
      waitingForTab = false;
      if (stopped) return;
      if (document.visibilityState === 'hidden') {
        waitingForTab = true;
        return;
      }
      if (Date.now() - started > POLL_GIVE_UP_MS) return stop('unavailable', 'poll');
      const { fetchImpl, apiBase, credentials, messages } = bindingRef.current;
      let response: Response;
      try {
        response = await (fetchImpl ?? fetch)(statusUrl(apiBase, processingKey), {
          credentials,
          signal: control.signal,
          headers: { accept: 'application/json' },
        });
      } catch {
        if (stopped) return;
        const failure = failureOf(navigator.onLine === false ? 'offline' : 'network_lost', messages);
        onKey((v) => ({ ...v, failure: { ...failure, retryable: true }, again: 'poll' }));
        return later();
      }
      if (stopped) return;
      if (response.status === 401) return stop('session_expired', 'poll');
      if (response.status === 404) return stop('unavailable', null);
      let body: unknown = null;
      try {
        body = response.ok ? ((await response.json()) as unknown) : null;
      } catch {
        body = null;
      }
      if (stopped) return;
      const parsed = response.ok ? readStatus(bindingRef.current.core, body) : null;
      if (!parsed?.success) return unsettled();
      bad = 0;
      const state = parsed.data.data;
      if (state.status === 'processing') {
        onKey((v) => (v.failure ? { ...v, failure: null, again: null } : v));
        return later();
      }
      stopped = true;
      if (state.status === 'ready') {
        const asset: VideoAsset = { videoKey: processingKey, status: 'ready', durationSeconds: state.durationSeconds };
        const ready: View = { ...EMPTY, stage: 'ready', asset };
        onKey(() => ready);
        restRef.current = ready;
        onChangeRef.current?.(asset);
        return;
      }
      const asset: VideoAsset = {
        videoKey: processingKey,
        status: 'failed',
        reason: state.reason,
        ...(state.cause && { cause: state.cause }),
      };
      const failed: View = { ...EMPTY, stage: 'failed', asset, failure: failureOfState(state, messages) };
      onKey(() => failed);
      onChangeRef.current?.(asset);
    };

    const onVisible = (): void => {
      if (waitingForTab && document.visibilityState === 'visible') void tick();
    };
    const onOnline = (): void => {
      if (stopped || !timer) return;
      clearTimeout(timer);
      void tick();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    void tick();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      control.abort();
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
    };
    // Everything else is read through `bindingRef`; a new key or a retry restarts the follow.
  }, [processingKey, nonce]);

  const posterKey = view.stage === 'ready' && view.asset ? core.posterKeyOf(view.asset.videoKey) : null;
  const posterUrl = posterKey && binding.mediaUrl ? binding.mediaUrl(posterKey) : null;
  const failure = view.failure ? { ...view.failure, retryable: view.failure.retryable && view.again !== null } : null;

  return {
    phase: phaseOf(view),
    progress: view.stage === 'sending' ? view.fraction : null,
    asset: view.asset,
    posterUrl,
    failure,
    accept: ACCEPT,
    pick,
    retry,
    abort,
    remove,
    dismissFailure,
    openPicker: open,
    pickerRef: inputRef,
  };
}
