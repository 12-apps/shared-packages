import { VIDEO_SNIFF_BYTES } from '../formats';
import { VIDEO_UPLOAD_PROBLEMS } from '../problems';
import type { WebFailureKind } from './copy';
import type { Ctl } from './control';
import { failureOf, problemOf } from './failures';
import { readHead } from './read-head';
import { sendVideo, uploadUrl, type VideoSendOutcome } from './video-request';
import { EMPTY, type VideoAsset, type View } from './view';

/** The check in the browser, the one POST with its progress, and what its answer means. */

/** Show a failure, unless the pick it belongs to is gone. */
export function fail(ctl: Ctl, run: number, kind: WebFailureKind, again: View['again']): void {
  if (!ctl.mounted.current || ctl.run.current !== run) return;
  const failure = failureOf(kind, ctl.binding.current.messages);
  ctl.setView({ stage: 'failed', fraction: null, asset: null, failure, again: failure.retryable ? again : null });
}

function accepted(ctl: Ctl, run: number, outcome: Extract<VideoSendOutcome, { kind: 'response' }>): void {
  if (outcome.status >= 200 && outcome.status < 300) {
    const parsed = ctl.binding.current.core.schemas.uploadAccepted.safeParse(outcome.body);
    if (!parsed.success) return fail(ctl, run, 'unavailable', 'send');
    const asset: VideoAsset = { videoKey: parsed.data.data.videoKey, status: 'processing' };
    ctl.setView({ stage: 'processing', fraction: null, asset, failure: null, again: null });
    ctl.rest.current = EMPTY;
    ctl.onChange.current?.(asset);
    return;
  }
  if (outcome.status === 401) return fail(ctl, run, 'session_expired', 'send');
  return fail(ctl, run, problemOf(outcome.body, VIDEO_UPLOAD_PROBLEMS) ?? 'unavailable', 'send');
}

function transportKind(): WebFailureKind {
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  return offline ? 'offline' : 'network_lost';
}

/** Check `file`, send it, and settle the view with what the server answers. */
export async function startSend(ctl: Ctl, file: File, run: number): Promise<void> {
  const { core, apiBase, credentials, xhrFactory } = ctl.binding.current;
  const alive = (): boolean => ctl.mounted.current && ctl.run.current === run;
  // The size first: it needs no read, so a 60 MB file is refused before anything else happens.
  if (!(file.size <= core.limits.maxBytes)) return fail(ctl, run, 'too_large', null);
  let head: Uint8Array;
  try {
    head = await readHead(file, VIDEO_SNIFF_BYTES);
  } catch {
    return fail(ctl, run, 'unreadable_file', null);
  }
  if (!alive()) return;
  const check = core.checkUpload({ head, byteLength: file.size });
  if (!check.ok) return fail(ctl, run, check.problem, null);
  const send = sendVideo(xhrFactory ? xhrFactory() : new XMLHttpRequest(), uploadUrl(apiBase), file, check.video.contentType, {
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
  if (outcome.kind === 'transport') return fail(ctl, run, transportKind(), 'send');
  accepted(ctl, run, outcome);
}
