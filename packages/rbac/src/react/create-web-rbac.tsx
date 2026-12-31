import { createRbacSurface, type WebRbac } from './create-rbac-surface';
import { MemberScreen } from './member-screen';
import type { RbacWebConfig } from './web-config';

/**
 * The one thing this package exposes to a FRONTEND host (12-13).
 *
 * Everything the roles + team admin IS — the catalog grid, the permission
 * picker with its governance affordances, the roster, the unified role-edit
 * dialog, the wire calls between them — lives inside this package. The host
 * names where the API is mounted and supplies every sentence the screens
 * render, and that is the whole wiring.
 *
 * The screens sit on the package's own `./react` context: the surface fetches
 * the caller's resolved permission set from `GET <apiBase>/permissions` and
 * mounts an `RbacProvider` around itself, so `useCan`/`<Can>` gate every
 * affordance the same way the endpoints gate every write.
 */
export function createWebRbac<P extends string = string>(config: RbacWebConfig<P>): WebRbac {
  return createRbacSurface(config, { MemberScreen, kept: null });
}
