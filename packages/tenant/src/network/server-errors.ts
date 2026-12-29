/**
 * The network routes' refusals: each refusal of the places' rules, or of the
 * permission at a place, as a problem that names its field, and each problem
 * as a status and the response envelope `{ error, problems }`.
 *
 * A problem is a REFUSAL: nothing was written, and the caller can act on it
 * (pick another code, ask for a place they hold). Everything else (the host's
 * port or hook throwing, a row that disagrees with its own path) is a FAILURE:
 * thrown on, logged by the route and answered 500.
 */
import { TenantTreeError } from '../tree/path';
import { TenantPlaceError } from './places-types';
import type { TenantNetworkResponse as WireResponse } from './wire';

/** Why the caller may not act there: no grant covers the place, or the place is in another network. */
type TenantNetworkAccessCode = 'forbidden' | 'other-network';

/** Every problem code a network route answers: the places' own, the tree's, and the access codes. */
export type TenantNetworkProblemCode =
  | TenantPlaceError['code']
  | 'cycle'
  | 'moved'
  | 'invalid-id'
  | TenantNetworkAccessCode;

/** One refusal: `path` names the input (`id`, `parentId`, `rows[2].code`). */
export interface TenantNetworkProblem {
  path: string;
  code: TenantNetworkProblemCode;
  message: string;
}

/** Thrown inside a route for a refusal the package itself decides (access, a missing place). */
export class TenantNetworkRefusal extends Error {
  readonly problem: TenantNetworkProblem;

  constructor(problem: TenantNetworkProblem) {
    super(problem.message);
    this.name = 'TenantNetworkRefusal';
    this.problem = problem;
  }
}

/** The tree's refusals a caller can act on; `corrupt-path` and `unknown-tenant` are host failures. */
const TREE_REFUSALS: Record<string, string | undefined> = {
  cycle: 'parentId',
  moved: '',
  'invalid-id': '',
};

/** Strip the package prefix: the message is about the input, not about who threw it. */
function messageOf(error: Error): string {
  return error.message.replace(/^@12-apps\/tenant: /u, '');
}

function joinPath(prefix: string, field: string | undefined): string {
  if (field === undefined || field === '') return prefix;
  return prefix === '' ? field : `${prefix}.${field}`;
}

/**
 * The problem a thrown error is, under `prefix` (`rows[3]`, or '' on a single
 * route) with `fallbackField` when the error names none; `null` when it is a
 * failure and must be thrown on.
 */
export function problemOf(error: unknown, prefix: string, fallbackField = ''): TenantNetworkProblem | null {
  if (error instanceof TenantNetworkRefusal) {
    return { ...error.problem, path: joinPath(prefix, error.problem.path) };
  }
  if (error instanceof TenantPlaceError) {
    return {
      path: joinPath(prefix, error.field ?? fallbackField),
      code: error.code,
      message: messageOf(error),
    };
  }
  if (error instanceof TenantTreeError && error.code in TREE_REFUSALS) {
    const field = TREE_REFUSALS[error.code] || fallbackField;
    return {
      path: joinPath(prefix, field),
      code: error.code as TenantNetworkProblemCode,
      message: messageOf(error),
    };
  }
  return null;
}

const STATUS: Partial<Record<TenantNetworkProblemCode, [number, string]>> = {
  forbidden: [403, 'forbidden'],
  'other-network': [403, 'forbidden'],
  'unknown-place': [404, 'not-found'],
  'code-taken': [409, 'conflict'],
  'address-taken': [409, 'conflict'],
  'has-units': [409, 'conflict'],
  'confirm-required': [409, 'conflict'],
  moved: [409, 'conflict'],
};

/** A single route's answer to one refusal: 403, 404, 409, else 422. */
export function refusalResponse(problem: TenantNetworkProblem, extra: Record<string, unknown> = {}): WireResponse {
  const [status, error] = STATUS[problem.code] ?? [422, 'invalid'];
  return { status, body: { error, problems: [problem], ...extra } };
}

/** The bulk write's answer to its refusals: 403 when any is an access refusal, else 422 with every one. */
export function bulkRefusalResponse(problems: readonly TenantNetworkProblem[]): WireResponse {
  const denied = problems.some((problem) => problem.code === 'forbidden' || problem.code === 'other-network');
  return denied
    ? { status: 403, body: { error: 'forbidden', problems } }
    : { status: 422, body: { error: 'invalid-rows', problems } };
}
