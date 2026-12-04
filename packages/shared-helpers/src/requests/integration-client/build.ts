import type { IntegrationHeaders, IntegrationQuery, IntegrationQueryValue, IntegrationRequest } from './types';

function appendQuery(params: URLSearchParams, key: string, value: IntegrationQueryValue): void {
  if (value === undefined || value === null) return;
  params.append(key, String(value));
}

function toParams(record: Record<string, IntegrationQueryValue | readonly IntegrationQueryValue[]>): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(record)) {
    const values: readonly IntegrationQueryValue[] = Array.isArray(value) ? value : [value as IntegrationQueryValue];
    values.forEach(v => appendQuery(params, key, v));
  }
  return params;
}

/** Slashes trimmed by index, not by a `/+$` pattern, which backtracks quadratically on a long run of slashes. */
function trimSlashesEnd(value: string): string {
  let end = value.length;
  while (end > 0 && value.charCodeAt(end - 1) === 47) end -= 1;
  return value.slice(0, end);
}

function trimSlashesStart(value: string): string {
  let start = 0;
  while (start < value.length && value.charCodeAt(start) === 47) start += 1;
  return value.slice(start);
}

/** `baseUrl` + `path` + `query`, with exactly one slash between the first two. */
export function buildUrl(baseUrl: string, path: string, query?: IntegrationQuery): string {
  const base = trimSlashesEnd(baseUrl);
  const rel = trimSlashesStart(path);
  const url = rel === '' ? base : `${base}/${rel}`;
  const search = query ? toParams(query).toString() : '';
  if (search === '') return url;
  return `${url}${url.includes('?') ? '&' : '?'}${search}`;
}

interface BuiltBody {
  body?: RequestInit['body'];
  contentType?: string;
}

function buildBody(request: IntegrationRequest): BuiltBody {
  if (request.json !== undefined) {
    return { body: JSON.stringify(request.json), contentType: 'application/json' };
  }
  if (request.form !== undefined) {
    return { body: toParams(request.form).toString(), contentType: 'application/x-www-form-urlencoded' };
  }
  return { body: request.body as RequestInit['body'] };
}

/** The `RequestInit` every attempt of one call sends (minus its signal). */
export function buildInit(
  method: string,
  defaults: IntegrationHeaders,
  request: IntegrationRequest,
): RequestInit {
  const headers = new Headers(defaults);
  const { body, contentType } = buildBody(request);
  if (contentType && !headers.has('content-type')) headers.set('content-type', contentType);
  for (const [key, value] of Object.entries(request.headers ?? {})) headers.set(key, value);
  if (request.idempotencyKey !== undefined) headers.set('idempotency-key', request.idempotencyKey);
  return { method, headers, body };
}
