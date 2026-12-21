import { readBodyCapped } from '@12-apps/storage/server';

import type { VideoUploadProblem } from '../problems';
import { SourceNotPublicError } from './guarded-fetch';
import type { VideoSourceFetch } from './ports';

/** A source URL's file, or why it was refused. */
export type SourceDownload =
  | { ok: true; bytes: Uint8Array }
  | {
      ok: false;
      problem: VideoUploadProblem;
      /** Set when the failure is not one a bad link explains, so it is worth a log line. */
      unexpected?: unknown;
    };

interface SourceDeps {
  fetch: VideoSourceFetch;
  timeoutMs: number;
  maxBytes: number;
}

/** A link behind a shortener and a CDN takes two or three. */
const MAX_REDIRECTS = 5;

const REDIRECTS = new Set([301, 302, 303, 307, 308]);

function refused(problem: VideoUploadProblem, unexpected?: unknown): SourceDownload {
  return { ok: false, problem, ...(unexpected === undefined ? {} : { unexpected }) };
}

/** A complete https URL with no user or password in it, or `null`. */
function httpsUrl(text: string, base?: URL): URL | null {
  if (!URL.canParse(text, base)) return null;
  const url = new URL(text, base);
  return url.protocol === 'https:' && !url.username && !url.password ? url : null;
}

/** The error and its causes: a recorder may hand the original back wrapped. */
function chain(error: unknown): unknown[] {
  const links: unknown[] = [];
  let link = error;
  while (link instanceof Error && !links.includes(link)) {
    links.push(link);
    link = link.cause;
  }
  return links;
}

/** Why a request or its body failed, on the first address or on a later one. */
function failure(error: unknown, redirected: boolean): SourceDownload {
  const links = chain(error);
  if (links.some((link) => link instanceof SourceNotPublicError)) {
    return refused(redirected ? 'source_redirect_refused' : 'source_not_public');
  }
  // The network's own errors all carry a code (ENOTFOUND, ECONNRESET, CERT_…).
  // One without it is a defect, in this package or in the host's wrapper.
  const network = links.some((link) => typeof (link as { code?: unknown }).code === 'string');
  return refused('source_unavailable', network ? undefined : error);
}

async function follow(deps: SourceDeps, first: URL, signal: AbortSignal): Promise<SourceDownload> {
  let url = first;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    try {
      const response = await deps.fetch(url, { signal });
      const location = response.headers.get('location');
      if (!REDIRECTS.has(response.status) || location === null) {
        if (!response.ok) return refused('source_unavailable');
        const bytes = await readBodyCapped(response, deps.maxBytes);
        return bytes === null ? refused('too_large') : { ok: true, bytes };
      }
      await response.body?.cancel();
      const next = httpsUrl(location, url);
      if (!next) return refused('source_redirect_refused');
      url = next;
    } catch (error) {
      return failure(error, hop > 0);
    }
  }
  return refused('source_unavailable');
}

/**
 * Read the file behind `sourceUrl`: https only, never a private address, every
 * redirect judged like the first address, no more than `maxBytes`, and all of
 * it within `timeoutMs`.
 */
export async function downloadSource(deps: SourceDeps, sourceUrl: string): Promise<SourceDownload> {
  const first = httpsUrl(sourceUrl);
  if (!first) return refused('source_not_https');
  const aborter = new AbortController();
  let timer: NodeJS.Timeout | undefined;
  // Raced, not only aborted: a wrapper that drops the signal must not hold the request open.
  const timeout = new Promise<SourceDownload>((resolve) => {
    timer = setTimeout(() => resolve(refused('source_timeout')), deps.timeoutMs);
  });
  try {
    return await Promise.race([follow(deps, first, aborter.signal), timeout]);
  } finally {
    clearTimeout(timer);
    // Whatever was refused half way is still being sent: hang up on it.
    aborter.abort();
  }
}
