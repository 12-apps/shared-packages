import { BillingConfigError, BillingNotRootError } from "./errors";

/**
 * Only a root tenant holds a subscription (FUT-8321); the units under it are
 * covered by the root's. The host knows its own tree, so it gives the check.
 */
export interface RootCheck {
  /** True only for a root. Anything else, `true` aside, is read as not a root. */
  isRoot(tenantId: string): boolean | Promise<boolean>;
}

export interface RootGuard {
  /** Resolves for a root; rejects with `BillingNotRootError` otherwise. */
  assertCanSubscribe(tenantId: string): Promise<void>;
  /** The same check, before a change of plan or period. */
  assertCanSwitch(tenantId: string): Promise<void>;
}

/**
 * The guard the subscribe and the switch flows run first. A check that
 * throws or rejects surfaces as it is: a lost answer is neither a root nor a
 * refusal, and the host reports it.
 */
export function createRootGuard(check: RootCheck): RootGuard {
  if (typeof check?.isRoot !== "function") {
    throw new BillingConfigError("root guard", "`isRoot` is required");
  }
  const assert = async (tenantId: string, act: "subscribe" | "switch"): Promise<void> => {
    const root = await check.isRoot(tenantId);
    if (root !== true) throw new BillingNotRootError(tenantId, act);
  };
  return {
    assertCanSubscribe: (tenantId) => assert(tenantId, "subscribe"),
    assertCanSwitch: (tenantId) => assert(tenantId, "switch"),
  };
}
