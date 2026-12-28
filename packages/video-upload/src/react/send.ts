import { VIDEO_SNIFF_BYTES } from '../formats';
import { VIDEO_UPLOAD_PROBLEMS } from '../problems';
import type { WebFailureKind } from './copy';
import { isCurrent, type Ctl, type Turn } from './control';
import { failureOf, problemOf } from './failures';
import { readHead } from './read-head';
import { sendVideo, uploadUrl, type VideoSendOutcome } from './video-request';
import { EMPTY, type VideoAsset, type View } from './view';

/** The check in the browser, the one POST with its progress, and what its answer means. */

/** Show a failure, unless the pick it belongs to is gone. */
function fail(ctl: Ctl, turn: Turn, kind: WebFailureKind, again: View['again']): void {
  if (!isCurrent(ctl, turn)) return;
  const failure = failureOf(kind, ctl.binding.current.messages);
  ctl.setView({ stage: 'failed', fraction: null, asset: null, failure, again: failure.retryable ? again : null });
}

function accepted(ctl: Ctl, turn: Turn, outcome: Extract<VideoSendOutcome, { kind: 'response' }>): void {
  if (outcome.status >= 200 && outcome.status < 300) {
    const parsed = ctl.binding.current.core.schemas.uploadAccepted.safeParse(outcome.body);
    if (!parsed.success) return fail(ctl, turn, 'unavailable', 'send');
    const asset: VideoAsset = { videoKey: parsed.data.data.videoKey, status: 'processing' };
    ctl.setView({ stage: 'processing', fraction: null, asset, failure: null, again: null });
    ctl.rest.current = EMPTY;
    ctl.onChange.current?.(asset);
    return;
  }
  if (outcome.status === 401) return fail(ctl, turn, 'session_expired', 'send');
  return fail(ctl, turn, problemOf(outcome.body, VIDEO_UPLOAD_PROBLEMS) ?? 'unavailable', 'send');
}

function transportKind(): WebFailureKind {
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  return offline ? 'offline' : 'network_lost';
}

/** Check `file`, send it, and settle the view with what the server answers. */
export async function startSend(ctl: Ctl, file: File, turn: Turn): Promise<void> {
  const { core, apiBase, query, credentials, xhrFactory } = ctl.binding.current;
  const alive = (): boolean => isCurrent(ctl, turn);
  // The size first: it needs no read, so a 60 MB file is refused before anything else happens.
  if (!(file.size <= core.limits.maxBytes)) return fail(ctl, turn, 'too_large', null);
  let head: Uint8Array;
  try {
    head = await readHead(file, VIDEO_SNIFF_BYTES);
  } catch {
    return fail(ctl, turn, 'unreadable_file', null);
  }
  if (!alive()) return;
  const check = core.checkUpload({ head, byteLength: file.size });
  if (!check.ok) return fail(ctl, turn, check.problem, null);
  const send = sendVideo(xhrFactory ? xhrFactory() : new XMLHttpRequest(), uploadUrl(apiBase, query), file, check.video.contentType, {
    withCredentials: credentials === 'include',
    onProgress: (loaded, total) => {
      if (!alive()) return;
      const fraction = total > 0 ? Math.min(1, loaded / total) : null;
      ctl.setView((v) => (v.stage === 'sending' ? { ...v, fraction } : v));
    },
  });
  ctl.send.current = send;
  const outcome = await send.outcome;
  if (ctl.send.current === send) ctl.send.current = null;
  if (!alive() || outcome.kind === 'aborted') return;
  if (outcome.kind === 'transport') return fail(ctl, turn, transportKind(), 'send');
  accepted(ctl, turn, outcome);
}
