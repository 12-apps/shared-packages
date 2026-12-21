import { readBodyCapped } from '@12-apps/storage/server';

import type { UploadAccepted, VideoStatusRead } from '../lifecycle';
import { VIDEO_UPLOAD_PATHS } from '../paths';
import { VIDEO_UPLOAD_PROBLEM_STATUS, type VideoUploadProblem } from '../problems';
import { acceptUpload } from './accept';
import type { ServerDeps } from './objects';
import type { ApiVideoUploadConfig, VideoSourceFetch, VideoUploadActor } from './ports';
import { downloadSource } from './source';

/** The endpoints, as framework-neutral descriptors, in `@12-apps/storage`'s shape. */

export interface VideoUploadRouteContext {
  actor: VideoUploadActor | null;
  params: Record<string, string | undefined>;
  request: Request;
  /** The language to answer in. Absent is not an error. */
  locale?: string;
}

export interface VideoUploadRouteResponse {
  status: number;
  body: unknown;
}

export interface VideoUploadRoute {
  method: 'GET' | 'POST';
  /** Path suffix, relative to the mount. */
  path: string;
  handle(context: VideoUploadRouteContext): Promise<VideoUploadRouteResponse>;
}

interface RoutesDeps extends ServerDeps, Pick<ApiVideoUploadConfig, 'messages' | 'sourceTimeoutMs'> {
  sourceFetch: VideoSourceFetch;
}

/** `{ sourceUrl }` is at most 2048 characters. */
const MAX_JSON_BYTES = 16 * 1024;

const FORBIDDEN: VideoUploadRouteResponse = { status: 403, body: { error: 'forbidden' } };
const NOT_FOUND: VideoUploadRouteResponse = { status: 404, body: { error: 'not_found' } };
const INVALID_BODY: VideoUploadRouteResponse = { status: 400, body: { error: 'invalid_body' } };

/** The upload's bytes, or why there are none. */
type Received = { bytes: Uint8Array } | { problem: VideoUploadProblem };

/** What an upload in progress is about: its key is minted before its bytes are read. */
interface Upload {
  scope: string;
  videoKey: string;
}

function refuse(
  deps: RoutesDeps,
  context: VideoUploadRouteContext,
  problem: VideoUploadProblem,
): VideoUploadRouteResponse {
  const messages = deps.messages({ ...deps.core.limits, locale: context.locale });
  return { status: VIDEO_UPLOAD_PROBLEM_STATUS[problem], body: { error: messages[problem], problem } };
}

/** The one path both POSTs take: quota, bytes, checks, store, queue. */
async function handleUpload(
  deps: RoutesDeps,
  context: VideoUploadRouteContext,
  scope: string,
  receive: (upload: Upload) => Promise<Received>,
): Promise<VideoUploadRouteResponse> {
  let videoKey: string | undefined;
  try {
    ({ videoKey } = deps.core.mintKeys(scope));
    // Asked again, atomically, when the row is created. Asked here so that a
    // full scope does not send its whole file first.
    const full = deps.core.checkCount(await deps.records.countActive(scope));
    if (full) return refuse(deps, context, full);
    const received = await receive({ scope, videoKey });
    if ('problem' in received) return refuse(deps, context, received.problem);
    const problem = await acceptUpload(deps, { scope, videoKey, bytes: received.bytes });
    if (problem) return refuse(deps, context, problem);
    const body: UploadAccepted = { data: { videoKey, status: 'processing' } };
    return { status: 200, body };
  } catch (error) {
    deps.logger.error('[video-upload] an upload failed', { videoKey, scope, error });
    throw error;
  }
}

/** The raw bytes of the request, held to the cap while they stream in. */
async function receiveBody(deps: RoutesDeps, request: Request): Promise<Received> {
  const bytes = await readBodyCapped(request, deps.core.limits.maxBytes);
  return bytes === null ? { problem: 'too_large' } : { bytes };
}

/** The file behind the caller's URL. */
async function receiveSource(deps: RoutesDeps, sourceUrl: string, upload: Upload): Promise<Received> {
  const source = await downloadSource(
    { fetch: deps.sourceFetch, timeoutMs: deps.sourceTimeoutMs, maxBytes: deps.core.limits.maxBytes },
    sourceUrl,
  );
  if (source.ok) return { bytes: source.bytes };
  if (source.unexpected !== undefined) {
    deps.logger.error('[video-upload] a source URL failed unexpectedly', {
      ...upload,
      error: source.unexpected,
    });
  }
  return { problem: source.problem };
}

async function readSourceUrl(deps: RoutesDeps, request: Request): Promise<string | null> {
  const bytes = await readBodyCapped(request, MAX_JSON_BYTES);
  if (bytes === null) return null;
  try {
    const parsed = deps.core.schemas.uploadFromUrl.safeParse(JSON.parse(new TextDecoder().decode(bytes)));
    return parsed.success ? parsed.data.sourceUrl : null;
  } catch {
    return null;
  }
}

/** The key as minted, whether or not the adapter decoded the path parameter. */
function keyParam(deps: RoutesDeps, raw: string, scope: string): string | null {
  const candidates = [raw];
  try {
    candidates.push(decodeURIComponent(raw));
  } catch {
    // Not an encoded key: the raw form is the only candidate.
  }
  return candidates.find((key) => deps.core.parseKey(key, scope)?.member === 'video') ?? null;
}

async function handleStatus(
  deps: RoutesDeps,
  { actor, params }: VideoUploadRouteContext,
): Promise<VideoUploadRouteResponse> {
  if (!actor) return FORBIDDEN;
  const { scope } = actor;
  // Another scope's key and one that never existed answer alike.
  const videoKey = keyParam(deps, params.key ?? '', scope);
  if (!videoKey) return NOT_FOUND;
  try {
    const record = await deps.records.get(videoKey);
    if (record?.scope !== scope) return NOT_FOUND;
    const body: VideoStatusRead = { data: { videoKey, ...record.state } };
    return { status: 200, body };
  } catch (error) {
    deps.logger.error('[video-upload] could not read a status', { videoKey, scope, error });
    throw error;
  }
}

export function videoUploadRoutes(deps: RoutesDeps): readonly VideoUploadRoute[] {
  return [
    {
      method: 'POST',
      path: VIDEO_UPLOAD_PATHS.upload,
      async handle(context) {
        if (!context.actor?.mayUpload) return FORBIDDEN;
        return handleUpload(deps, context, context.actor.scope, () => receiveBody(deps, context.request));
      },
    },
    {
      method: 'POST',
      path: VIDEO_UPLOAD_PATHS.fromUrl,
      async handle(context) {
        if (!context.actor?.mayUpload) return FORBIDDEN;
        const sourceUrl = await readSourceUrl(deps, context.request);
        if (sourceUrl === null) return INVALID_BODY;
        return handleUpload(deps, context, context.actor.scope, (upload) =>
          receiveSource(deps, sourceUrl, upload),
        );
      },
    },
    {
      method: 'GET',
      path: VIDEO_UPLOAD_PATHS.status,
      handle: (context) => handleStatus(deps, context),
    },
  ];
}
