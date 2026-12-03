/**
 * The headless data contract: the diagnostics screen reads ONLY through this
 * interface, and the HOST implements it over its own API, auth and scope. No
 * fetch, no URL and no tenancy rule lives in this package.
 *
 * The three read methods have exactly the signatures of
 * `@12-apps/integration-log/query`'s `IntegrationLogReader`, so a host can
 * hand the database reader straight in (a server-rendered host), or write a
 * thin HTTP adapter that forwards the same arguments to its own endpoint.
 *
 * SCOPE IS THE CLIENT'S. The screen never assumes it may read across stores:
 * it passes a `tenantId` only when the operator picked one, and a client that
 * serves one store's view simply ignores the field (and offers no
 * `listTenants`, which hides the store filter).
 */
import type { IntegrationLogReader } from '@12-apps/integration-log';

/** One store the operator may filter by: an id and the name to show. */
export interface TenantOption {
  readonly id: string;
  readonly name: string;
}

export interface IntegrationDiagnosticsClient {
  /** Failures grouped by integration + operation + error class, most recent first, then most frequent. */
  failureSummary: IntegrationLogReader['failureSummary'];
  /** Attempts, newest first, keyset-paginated: the latest attempt of a group is read here. */
  list: IntegrationLogReader['list'];
  /** Every attempt for one correlation id, paginated by `nextCursor`. */
  timeline: IntegrationLogReader['timeline'];
  /**
   * The stores the operator may filter by. Omit it for a single-scope view:
   * the store filter is then not drawn and no `tenantId` is ever sent.
   */
  listTenants?(): Promise<readonly TenantOption[]>;
}
