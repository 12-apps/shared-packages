import type { AnyWebManifest } from '@12-apps/wiring';

/** The admin area both screen manifests declare: `web.ts` says why each row is there. */
export const rbacAreas = [
  {
    area: 'admin',
    routes: [
      { path: 'team', screen: 'TeamScreen', permission: 'team:read' },
      // The per-member profile the roster's rows open. NOT in `nav`: it is
      // reachable only from a row, and a nav entry to a route needing a
      // `:userId` it cannot supply is a link to nothing.
      { path: 'team/:userId', screen: 'MemberScreen', permission: 'team:read' },
      { path: 'roles', screen: 'RolesScreen', permission: 'roles:manage' },
    ],
    nav: [
      { testId: 'rbac-team', path: 'team', permission: 'team:read' },
      { testId: 'rbac-roles', path: 'roles', permission: 'roles:manage' },
    ],
  },
] as const satisfies AnyWebManifest['areas'];
