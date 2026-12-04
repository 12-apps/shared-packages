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

/** `baseUrl` + `path` + `query`, with exactly one slash between the first two. */
export function buildUrl(baseUrl: string, path: string, query?: IntegrationQuery): string {
  const base = baseUrl.replace(/\/+$/, '');
  const rel = path.replace(/^\/+/, '');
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
