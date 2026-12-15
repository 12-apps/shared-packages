/**
 * `@12-apps/rbac/react/permissions`: the permission check alone, for a screen
 * that runs on every device.
 *
 * `@12-apps/rbac/react` also ships the packaged admin screens, which are MUI
 * and reach the DOM, so a React Native bundle cannot take that entry. What a
 * screen needs to gate a control is only the provider, the hooks and `<Can>`,
 * and those are plain React: this entry re-exports exactly them, and its
 * `exports` entry carries a `react-native` condition that names the same
 * build, because there is nothing platform-specific to swap.
 *
 * It is the SAME context as `@12-apps/rbac/react`, not a copy: tsup's
 * `splitting` emits `context.tsx` as one chunk both entries import, so a host
 * that mounts `RbacProvider` from either entry feeds a screen reading from the
 * other. `permissions-entry.test.ts` holds both promises: the identity, and a
 * closure that imports `react` and nothing else.
 */
export {
  RbacProvider,
  useCan,
  usePermission,
  useRbacPermissions,
  type RbacProviderProps,
} from './context';
export { Can, type CanProps } from './can';
