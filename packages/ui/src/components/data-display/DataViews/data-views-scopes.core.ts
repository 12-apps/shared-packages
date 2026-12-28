import { useMemo } from "react";

/**
 * SCOPES — a page-level partition rendered as a strip of tabs under the toolbar.
 *
 * A scope is not a filter. Filters NARROW within the current partition and are
 * multi-select by design; a scope PARTITIONS and is exclusive, unless the table
 * binds a filter pill to its scopes (`FilterFieldConfig.bindsScopes`), which lets
 * several be active at once (`data-views-scope-picks.core`). The distinction
 * is load-bearing for three reasons, and each is why `FilterFieldConfig` alone
 * could not express these tabs:
 *
 *   1. A tab picks one, and a pill does not.
 *   2. They carry counts of the WHOLE query, which no client can compute under
 *      pagination — the count has to come off the response
 *      ({@link DataViewServer.scopeCounts}).
 *   3. They compose with the filters instead of competing with them: the scope
 *      picks the bucket, the pills narrow inside it.
 *
 * The `predicate` is deliberately opaque to this package. Only the host knows
 * what "recusados" selects; the component's whole job is to say WHICH scope is
 * active and let the server answer.
 */
export interface ScopeConfig {
  /** Stable id — travels in `DataViewQuery.scope` and in a saved view's state. */
  id: string;
  label: string;
  /**
   * Opaque payload the SERVER interprets. Omitted on the "all" scope. Never read
   * by this package: a scope is applied at the backend, never in the browser.
   */
  predicate?: unknown;
}

/**
 * The active scope id, resolved against what the table currently declares.
 *
 * Resolution happens at READ time, on purpose. A saved view is written once and
 * read many times, and the declared scopes change underneath it — a scope
 * removed after a view was saved must fall back at render rather than break the
 * view or, worse, emit a scope the backend rejects. Resolving on write would
 * bake the mistake in.
 *
 * Returns `undefined` when the table declares no scopes, which is what keeps
 * `scope` out of the emitted query entirely for every table that never opted in.
 */
export function resolveScope(scopes: ScopeConfig[], stored: string | undefined): string | undefined {
  if (scopes.length === 0) return undefined;
  const declared = stored !== undefined && scopes.some((scope) => scope.id === stored);
  return declared ? stored : scopes[0]?.id;
}

/**
 * The scope part of a comparable key. One scope reads the same from either key,
 * and none the same as an empty list, so a host may read its URL into whichever
 * it likes; several are a set, sorted.
 */
export function scopeSliceKey(slice: { scope?: string; scopes?: string[] }): string | string[] | null {
  const ids = slice.scopes ?? (slice.scope === undefined ? [] : [slice.scope]);
  return ids.length > 1 ? [...ids].sort() : (ids[0] ?? null);
}

/*
 * Typed here, not through node's types: the native program has none. At run
 * time it is the host's own global (node, a bundler's define, Metro's polyfill).
 */
declare const process: { env?: { NODE_ENV?: string } } | undefined;

/** Are we running outside production? Config mistakes fail loudly only here. */
export function isDevelopment(): boolean {
  return typeof process !== "undefined" && process.env?.NODE_ENV !== "production";
}

/**
 * Reject a table that partitions by a field AND declares a filter pill over the
 * same field. Two controls over one field is how a tab and a pill end up
 * contradicting each other — the pill says "estado ∈ {pago, recusado}" while the
 * tab says "estado = recusado", and nothing in either control can show the user
 * which one the server honoured.
 *
 * Throws in DEVELOPMENT ONLY. A thrown config error in production is strictly
 * worse than a duplicated control: the duplicate is confusing, the throw is a
 * blank page. Fail where it is seen and fixed.
 *
 * A pill bound to the scopes is the one exception, because it writes the same
 * selection the tabs do; its caller leaves it out of `fieldIds`.
 *
 * `scopeFieldId` is the field the scopes partition by, when the host knows it.
 * Absent, the scope IDS are checked against the field ids — which catches the
 * common shape where the scope ids ARE the field's values (`pago`, `recusado`)
 * declared a second time as a pill.
 */
export function assertNoScopePillOverlap(
  scopes: ScopeConfig[],
  fieldIds: string[],
  scopeFieldId?: string,
): void {
  if (scopes.length === 0 || !isDevelopment()) return;
  const clash = scopeFieldId !== undefined && fieldIds.includes(scopeFieldId) ? scopeFieldId : undefined;
  if (clash === undefined) return;
  throw new Error(
    `DataViews: the field "${clash}" is both the scope partition (scopes: ` +
      `${scopes.map((scope) => scope.id).join(", ")}) and a filter field (fields: ` +
      `${fieldIds.join(", ")}). A field may drive the scope tabs or a filter pill, not both — ` +
      `drop one of the two declarations, or bind the pill to the scopes with \`bindsScopes\`.`,
  );
}

/**
 * A development-only warning that scopes need server wiring. Scopes are resolved
 * and emitted, never applied in the browser: filtering locally would make the
 * counts, the "N de N" counter and the rendered rows disagree the moment a
 * second page exists.
 */
export function warnScopesNeedServer(scopes: ScopeConfig[], hasServer: boolean): void {
  if (scopes.length === 0 || hasServer || !isDevelopment()) return;
  // eslint-disable-next-line no-console -- a config warning has no other channel.
  console.warn(
    "DataViews: `scopes` require server mode. The scope is tracked and would be emitted, " +
      "but with no `server` there is nothing to emit it to and rows are NOT filtered in the browser. " +
      "Supply `server` (see DataViewServer) or drop the scopes.",
  );
}

/**
 * The scope configuration's setup-time checks, run once per configuration rather
 * than per render: reject a field that is both a scope partition and a filter
 * pill (development only — see `assertNoScopePillOverlap`), and warn about
 * scopes declared with no server to apply them.
 *
 * In a `useMemo` so a mistake surfaces during the FIRST render, where the stack
 * still points at the table that made it.
 */
export function useScopeConfigChecks(
  scopes: ScopeConfig[],
  fieldIds: string[],
  scopeFieldId: string | undefined,
  hasServer: boolean,
): void {
  useMemo(() => {
    assertNoScopePillOverlap(scopes, fieldIds, scopeFieldId);
    warnScopesNeedServer(scopes, hasServer);
    // Keyed on the ids rather than the arrays: hosts pass inline literals, so the
    // array identity changes every render while the configuration does not.
  }, [scopes, fieldIds.join(","), scopeFieldId, hasServer]);
}

/**
 * The lit tab's place in the strip: the first one for an id the table does not
 * declare, and -1 for `null`, which is several scopes active and no tab lit.
 */
export function activeTabIndex(scopes: ScopeConfig[], value: string | null | undefined): number {
  if (value === null) return -1;
  return Math.max(
    0,
    scopes.findIndex((scope) => scope.id === value),
  );
}

/** The accessible name of one tab: its label, plus its count when there is one. */
export function tabLabel(label: string, count: number | undefined): string {
  return count === undefined ? label : `${label}, ${count}`;
}

/**
 * Move focus + selection between tabs with the arrow keys, wrapping at both
 * ends. Selection FOLLOWS focus here (an "automatic activation" tab list): each
 * arrow press is one scope change, which is one query — the same cost as a
 * click, and it keeps the strip's behaviour identical whichever input the
 * operator uses.
 */
export function arrowTarget(key: string, index: number, total: number): number | null {
  if (key === "ArrowRight") return (index + 1) % total;
  if (key === "ArrowLeft") return (index - 1 + total) % total;
  if (key === "Home") return 0;
  if (key === "End") return total - 1;
  return null;
}
