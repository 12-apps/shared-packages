/**
 * How the RBAC screens reach their data (12-13) — the report-builder
 * transport doctrine: this is the ONLY way the surface performs I/O, so a
 * caller supplying one has substituted the entire backend without stubbing a
 * global. The default is same-origin `fetch` riding the browser's cookies.
 */

/**
 * Why a write was refused. `error` is the sentence to show. `status` and `body`
 * are what the server answered — set by {@link httpRbacTransport}, absent from
 * a failure that never reached it — for a host that recognises the answer
 * (a plan denial it can offer an upgrade for, FUT-3137) and acts on it.
 */
export interface RbacRefusal {
  error: string;
  status?: number;
  body?: unknown;
}

/** A write outcome the forms branch on — never a thrown mutation. */
export type RbacResult<T> = { ok: true; data: T } | ({ ok: false } & RbacRefusal);

export interface RbacTransport {
  /** A read. Returns the whole JSON payload (envelope included). */
  get<T>(path: string): Promise<T>;
  /** A write. Returns a {@link RbacResult} rather than rejecting. */
  send<T>(path: string, method: string, body?: unknown): Promise<RbacResult<T>>;
}

/**
 * A read the server refused. Still an `Error` with the message it always had;
 * the `status` lets a host recognise an answer it acts on (a plan denial, 402,
 * it offers its upgrade for, FUT-8315).
 */
export class RbacHttpError extends Error {
  readonly status: number;

  constructor(status: number, path: string) {
    super(`HTTP ${status} for ${path}`);
    this.name = 'RbacHttpError';
    this.status = status;
  }
}

/**
 * The HTTP status a refused read carries, from this package's
 * {@link RbacHttpError} or a host transport's own error alike (admin's
 * `ApiError`): any rejection with a numeric `status`. `undefined` otherwise.
 */
export function httpStatusOf(error: unknown): number | undefined {
  if (error === null || typeof error !== 'object' || !('status' in error)) return undefined;
  return typeof error.status === 'number' ? error.status : undefined;
}

async function readJson<T>(path: string): Promise<T> {
  const response = await fetch(path, {
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw new RbacHttpError(response.status, path);
  return (await response.json()) as T;
}

/**
 * @param fallbackError What a failed write says when the server sent no
 * sentence of its own — REQUIRED, the host's words. `createWebRbac` already
 * passes its (equally required) `copy.operationFailed`; only a host
 * constructing the transport directly writes it here. The old default was one
 * application's Portuguese, and the only string in this file the required-copy
 * port did not cover.
 */
export function httpRbacTransport(fallbackError: string): RbacTransport {
  return {
    get: readJson,
    async send<T>(path: string, method: string, body?: unknown): Promise<RbacResult<T>> {
      try {
        const response = await fetch(path, {
          method,
          credentials: 'same-origin',
          headers: {
            Accept: 'application/json',
            ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
          },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        });
        const payload = (await response.json().catch(() => null)) as
          | { data?: T; error?: string }
          | null;
        if (!response.ok) {
          return {
            ok: false,
            error: payload?.error ?? fallbackError,
            status: response.status,
            body: payload,
          };
        }
        return { ok: true, data: (payload?.data ?? payload) as T };
      } catch {
        return { ok: false, error: fallbackError };
      }
    },
  };
}
