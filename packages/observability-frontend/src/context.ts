/**
 * Who a report is about, WITHOUT identifying them, as both builds of the root
 * entry attach it: the web build as Sentry tags, the `react-native` build as
 * the `tags` of the detail it hands the host's reporter.
 *
 * Plain TypeScript with no import, so the native build may reach it.
 */

/**
 * Attach who this is, WITHOUT identifying them.
 *
 * The tenant is what separates "this page is broken" from "this page is broken
 * for one store's data", which is the difference between fixing code and fixing
 * a row. The e-mail and name on `SessionUser` are exactly the fields that must
 * not travel, so this takes a narrow object rather than a session.
 */
export interface ObservabilityContext {
  /** Store slug the caller is administering. */
  tenant?: string | null;
  /** The caller's role on that store — `OWNER`, `WAITER`, … */
  role?: string | null;
  /** True while acting as somebody else (super-admin). */
  impersonating?: boolean;
  /**
   * The store being WORN during an impersonation.
   *
   * A separate key from `tenant` on purpose. Two independent components set
   * this context — an app's layout knows the tenant, the shared impersonation
   * banner knows the impersonation — and if both wrote `tenant` the later
   * effect would silently overwrite the earlier one, in an order neither
   * controls.
   */
  impersonatedStore?: string | null;
}

/**
 * Only the keys the caller actually passed. `undefined` means "I don't know
 * about this one", which must not erase what another component already set;
 * `null` is the explicit "none".
 */
export function knownContext(next: ObservabilityContext): ObservabilityContext {
  return Object.fromEntries(Object.entries(next).filter(([, value]) => value !== undefined));
}

/** The tags a context becomes; a key that was never set gives no tag. */
export function contextTags(values: ObservabilityContext): Record<string, string> {
  const tags: Record<string, string> = {};
  if (values.tenant !== undefined) tags.tenant = values.tenant ?? "none";
  if (values.role !== undefined) tags.role = values.role ?? "anonymous";
  if (values.impersonating !== undefined) tags.impersonating = String(values.impersonating);
  if (values.impersonatedStore !== undefined) {
    tags.impersonated_store = values.impersonatedStore ?? "none";
  }
  return tags;
}
