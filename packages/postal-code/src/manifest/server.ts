/**
 * The server half of the manifest: what the host's server wires from this
 * package. Only the `http` capability: the lookup by postal code and the
 * search by street, as route descriptors the host mounts behind its own
 * guards. A plain value; the wiring contract is imported for its type only.
 */

import type { AnyServerManifest } from '@12-apps/wiring';

import { createApiPostalCode } from '../server';

export const postalCodeServerManifest = {
  name: '@12-apps/postal-code',
  http: { create: createApiPostalCode },
} as const satisfies AnyServerManifest;
