import { VIDEO_UPLOAD_PATHS, videoStatusPath } from '../paths';

/**
 * The two requests the browser half makes, to the package's own paths on the host's own
 * origin: ONE `POST` of the raw bytes (an XMLHttpRequest, the only browser API that
 * reports how many bytes of a request body have gone up) and the status `GET`.
 */

/** How a send ended, before its answer is read. */
export type VideoSendOutcome =
  | { kind: 'response'; status: number; body: unknown }
  | { kind: 'transport' }
  | { kind: 'aborted' };

/** A running send: its outcome, and the way to stop it. */
export interface VideoSend {
  outcome: Promise<VideoSendOutcome>;
  abort: () => void;
}

interface VideoSendHooks {
  /** Bytes of the body sent so far, out of `total` (`0` when the browser cannot tell). */
  onProgress: (loaded: number, total: number) => void;
}

/** `apiBase` + a path (no doubled slash) + the host's `query`, each key and value URL-encoded. */
function endpoint(apiBase: string, path: string, query?: Record<string, string>): string {
  const url = `${apiBase.replace(/\/$/, '')}${path}`;
  const pairs = Object.entries(query ?? {}).map(
    ([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`,
  );
  return pairs.length > 0 ? `${url}?${pairs.join('&')}` : url;
}

/** Where the bytes go. */
export function uploadUrl(apiBase: string, query?: Record<string, string>): string {
  return endpoint(apiBase, VIDEO_UPLOAD_PATHS.upload, query);
}

/** Where one video's status is read. */
export function statusUrl(apiBase: string, videoKey: string, query?: Record<string, string>): string {
  return endpoint(apiBase, videoStatusPath(videoKey), query);
}

/** The body of an answer, as JSON, or `null` when it is not (an HTML error page, an empty body). */
function parseBody(text: string): unknown {
  try {
    return text ? (JSON.parse(text) as unknown) : null;
  } catch {
    return null;
  }
}

/**
 * Send `file` with `xhr` (made by the caller, so a test can hand in a fake: jsdom fires
 * no upload events). Never rejects: every ending is a {@link VideoSendOutcome}.
 */
export function sendVideo(
  xhr: XMLHttpRequest,
  url: string,
  file: Blob,
  contentType: string,
  hooks: VideoSendHooks & { withCredentials: boolean },
): VideoSend {
  const outcome = new Promise<VideoSendOutcome>((resolve) => {
    xhr.open('POST', url);
    xhr.withCredentials = hooks.withCredentials;
    xhr.setRequestHeader('content-type', contentType);
    // A total the browser cannot compute is reported as 0: the fraction is then
    // unknown (a moving bar), never a bar stuck at a determinate 0 %.
    xhr.upload.onprogress = (event) => hooks.onProgress(event.loaded, event.lengthComputable ? event.total : 0);
    xhr.onload = () => {
      // Anything outside 100-599 never was an HTTP answer (a 0 is the browser giving up).
      if (xhr.status < 100 || xhr.status > 599) resolve({ kind: 'transport' });
      else resolve({ kind: 'response', status: xhr.status, body: parseBody(xhr.responseText) });
    };
    xhr.onerror = () => resolve({ kind: 'transport' });
    xhr.ontimeout = () => resolve({ kind: 'transport' });
    xhr.onabort = () => resolve({ kind: 'aborted' });
    xhr.send(file);
  });
  return { outcome, abort: () => xhr.abort() };
}
