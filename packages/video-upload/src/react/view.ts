import type { VideoUploadCore } from '../core';
import { VIDEO_CONTENT_TYPES, type VideoContainer } from '../formats';
import type { VideoStatus } from '../lifecycle';
import { VIDEO_FAILURE_CAUSES, type VideoFailureReason } from '../problems';
import type { WebVideoUploadMessages } from './copy';
import { failureOfState, type WebVideoFailure } from './failures';

/**
 * What the hook keeps between renders, and the pure functions that read it. Nothing here
 * touches React, a timer or the network.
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

/** What `createWebVideoUpload` binds. */
export interface VideoUploadBinding {
  apiBase: string;
  query?: Record<string, string>;
  core: VideoUploadCore;
  messages: WebVideoUploadMessages;
  mediaUrl?: (key: string) => string;
  fetchImpl?: typeof fetch;
  xhrFactory?: () => XMLHttpRequest;
  credentials: 'include' | 'same-origin';
}

export type Stage = 'empty' | 'sending' | 'processing' | 'ready' | 'failed';

export interface View {
  stage: Stage;
  fraction: number | null;
  asset: VideoAsset | null;
  failure: WebVideoFailure | null;
  /** What `retry()` does: send the file again, ask the status again, or nothing. */
  again: 'send' | 'poll' | null;
  /**
   * Which start of the view this is. The hook gives every view it sets whole the next number,
   * and the follow of a conversion depends on it: a view that starts again (a new subject, a
   * reset, a retry, a close, a cancel) is followed again, with no action having to say so.
   */
  start: number;
}

/** A view before the hook has numbered it. */
export type Fresh = Omit<View, 'start'>;

export const EMPTY: View = { stage: 'empty', fraction: null, asset: null, failure: null, again: null, start: 0 };

/** The extension a file of each container carries, as a picker hint (a file with no type still shows). */
const EXTENSIONS: Readonly<Record<VideoContainer, string>> = {
  mp4: '.mp4',
  mov: '.mov',
  webm: '.webm',
  matroska: '.mkv',
};

export const ACCEPT = [...Object.values(VIDEO_CONTENT_TYPES), ...Object.values(EXTENSIONS)].join(',');

/** The status body parsed, with a cause this version does not know removed first. */
export function readStatus(core: VideoUploadCore, body: unknown) {
  const data = (body as { data?: Record<string, unknown> } | null)?.data;
  if (data && 'cause' in data && !(VIDEO_FAILURE_CAUSES as readonly unknown[]).includes(data.cause)) {
    const rest = Object.fromEntries(Object.entries(data).filter(([key]) => key !== 'cause'));
    return core.schemas.statusRead.safeParse({ ...(body as object), data: rest });
  }
  return core.schemas.statusRead.safeParse(body);
}

export function viewOf(asset: VideoAsset | null | undefined, messages: WebVideoUploadMessages): View {
  if (!asset) return EMPTY;
  if (asset.status === 'ready') return { ...EMPTY, stage: 'ready', asset };
  if (asset.status === 'failed') {
    const failure = failureOfState({ reason: asset.reason ?? 'conversion_failed', cause: asset.cause }, messages);
    return { ...EMPTY, stage: 'failed', asset, failure };
  }
  return { ...EMPTY, stage: 'processing', asset };
}

export function phaseOf(view: View): VideoPhase {
  const kind = view.failure?.kind;
  if (kind === 'offline' || kind === 'network_lost') return 'offline';
  return view.stage === 'processing' ? 'converting' : view.stage;
}
