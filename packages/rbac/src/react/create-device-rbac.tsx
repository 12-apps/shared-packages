import { createRbacSurface, type WebRbac } from './create-rbac-surface';
import { createKeptSearches } from './list-address';
import { MemberScreen } from './member-screen-device';
import type { RbacWebConfig } from './web-config';

/**
 * The factory of a React Native app: the same surface over the same config,
 * with no router. The member is the bound screen's `userId`, and the lists'
 * searches wait in memory while a member is open.
 */
export function createDeviceRbac<P extends string = string>(config: RbacWebConfig<P>): WebRbac {
  return createRbacSurface(config, { MemberScreen, kept: createKeptSearches() });
}
