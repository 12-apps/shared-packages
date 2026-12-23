import type { Page } from '@playwright/test';

/**
 * The port a HOST implements to run the packaged network journeys.
 *
 * The journeys are portable because every assertion in them reads a test id
 * this package's own screen renders, or a name the run typed. What is not
 * portable is what surrounds it: how a host signs somebody in, where it routes
 * the screen, how it gets back to a known state, and which places it seeds.
 */

/** The seeded places the journeys act on, by id. */
export interface TenantNetworkFixtures {
  /** A name no seeded place uses, minted FRESH per call: the journeys write. */
  readonly newName: (prefix: string) => string;
  /** A unit, and a group that does not hold it, to move it into. */
  readonly move: { readonly unitId: string; readonly groupId: string };
  /** A group with no unit anywhere inside it, and at least one empty group inside it. */
  readonly emptyGroup: { readonly id: string; readonly innerIds: readonly [string, ...string[]] };
  /** A group that holds a unit. */
  readonly groupWithUnitId: string;
}

/** What a host must be able to do for these journeys to run in it. */
export interface TenantNetworkWorld {
  /**
   * Return the network to its seeded state and put the browser in a signed-in
   * state as somebody who manages all of it.
   */
  readonly signInAsManager: (page: Page) => Promise<void>;
  /** Land on the network screen, mounted with its `units`, and wait for the tree. */
  readonly openNetworkScreen: (page: Page) => Promise<void>;
  readonly fixtures: TenantNetworkFixtures;
}

let installed: TenantNetworkWorld | null = null;

/**
 * Install the host's implementation. Call this from a module inside the host's
 * OWN steps glob: playwright-bdd imports every step file before any scenario
 * runs, so a top-level call there is registered in time, in every worker.
 */
export function defineTenantNetworkWorld(world: TenantNetworkWorld): void {
  installed = world;
}

/** The installed world, or a refusal naming the fix. */
export function tenantNetworkWorld(): TenantNetworkWorld {
  if (!installed) {
    throw new Error(
      'No tenant network e2e world is installed. Call defineTenantNetworkWorld({ … }) from a ' +
        'module inside your own `steps` glob.',
    );
  }
  return installed;
}
