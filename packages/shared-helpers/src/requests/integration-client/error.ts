export type IntegrationErrorKind = 'timeout' | 'network' | 'http';

export interface IntegrationErrorInit {
  integration: string;
  method: string;
  path: string;
  kind: IntegrationErrorKind;
  attempts: number;
  status?: number;
  providerCode?: string;
  body?: string;
  cause?: unknown;
  detail?: string;
}

/** The error every failed integration call throws, after its retries. */
export class IntegrationError extends Error {
  readonly integration: string;
  readonly method: string;
  /** The request path, never its query string. */
  readonly path: string;
  readonly kind: IntegrationErrorKind;
  readonly attempts: number;
  readonly status?: number;
  /** The provider's own error code, from a JSON body's `error.code` or `code`. */
  readonly providerCode?: string;
  /** The last response body, trimmed to at most 2 KB. */
  readonly body?: string;

  constructor(init: IntegrationErrorInit) {
    super(describe(init), init.cause === undefined ? undefined : { cause: init.cause });
    this.name = 'IntegrationError';
    this.integration = init.integration;
    this.method = init.method;
    this.path = init.path;
    this.kind = init.kind;
    this.attempts = init.attempts;
    this.status = init.status;
    this.providerCode = init.providerCode;
    this.body = init.body;
  }
}

function describe(init: IntegrationErrorInit): string {
  const outcome = init.status === undefined ? init.kind : `HTTP ${init.status}`;
  const code = init.providerCode === undefined ? '' : ` (code ${init.providerCode})`;
  const detail = init.detail ? `: ${init.detail}` : '';
  const plural = init.attempts === 1 ? '' : 's';
  return `${init.integration} ${init.method} ${init.path} failed with ${outcome}${code} after ${init.attempts} attempt${plural}${detail}`;
}
