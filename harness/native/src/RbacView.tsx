import { composePermissions, definePermissionContribution, RBAC_PERMISSIONS } from '@12-apps/rbac';
import { rbacWebManifest } from '@12-apps/rbac/manifest/web';
import { PT_BR_RBAC_WEB_COPY, type RbacTransport } from '@12-apps/rbac/react';
import { Button } from '@12-apps/ui/form/Button';
import { Stack } from '@12-apps/ui/layout/Stack';
import * as React from 'react';

/**
 * The roles, roster and member screens of `@12-apps/rbac/react` as Metro
 * resolves them from the PUBLISHED tarball: both entries through their
 * `react-native` condition, with no router around them. The android export
 * bundling them is the proof that no router and no MUI comes along. The spec
 * walks the same screens on the web export. Every write is refused in the same
 * words, so the refusal can be looked at.
 */
const HOST = definePermissionContribution({
  source: 'native-harness',
  permissions: {
    'copies:read': { kind: 'class' },
    'copies:move': { kind: 'class' },
    'budget:manage': { kind: 'class', ownerMarker: true },
  },
  labels: {
    domains: { copies: 'Exemplares', budget: 'Orçamento' },
    actions: { read: 'Ver', move: 'Movimentar', manage: 'Gerenciar' },
  },
});
const CATALOG = composePermissions(RBAC_PERMISSIONS, HOST).withRoles({
  roles: [
    { name: 'DIRECTOR', permissions: '*' },
    { name: 'HEAD_LIBRARIAN', permissions: ['copies:read', 'copies:move', 'team:read', 'team:manage', 'roles:manage'] },
    { name: 'CLERK', permissions: ['copies:read'] },
  ],
  ownerRoles: ['DIRECTOR'],
  leafOnlyRoles: [],
  platformOnlyRoles: [],
  roleLabels: { DIRECTOR: 'Diretora', HEAD_LIBRARIAN: 'Bibliotecário-chefe', CLERK: 'Atendente de balcão' },
});

const PEOPLE = [
  { userId: 'u-ana', name: 'Ana Prado', role: 'HEAD_LIBRARIAN', active: true },
  { userId: 'u-bia', name: 'Beatriz Fernandes de Albuquerque Nunes', role: 'CLERK', active: true },
  { userId: 'u-caio', name: 'Caio Lima', role: 'CLERK', active: false },
].map((person) => ({
  ...person,
  email: `${person.userId}@example.com`,
  image: null,
  status: person.active ? 'ENABLED' : 'DISABLED',
}));

const ROLES = [
  { id: 'r1', name: 'HEAD_LIBRARIAN', permissions: ['copies:read', 'copies:move', 'team:read', 'team:manage', 'roles:manage'], kind: 'SYSTEM' },
  { id: 'r2', name: 'CLERK', permissions: ['copies:read'], kind: 'SYSTEM' },
  { id: 'r3', name: 'Voluntário de fim de semana', permissions: ['copies:read'], kind: 'CUSTOM' },
].map((role) => ({ ...role, description: null, locked: false }));

const page = (data: readonly unknown[]) => ({
  data,
  pagination: { total: data.length, page: 1, pageSize: 20, pageCount: 1, hasNextPage: false },
});

function answer(path: string): unknown {
  const [route, query = ''] = path.split('?');
  const words = /(?:^|&)q=([^&]*)/.exec(query)?.[1]?.toLowerCase() ?? '';
  switch (route) {
    case '/api/admin/permissions':
      return { data: { permissions: ['team:read', 'team:manage', 'roles:manage'] } };
    case '/api/admin/roles':
      return page(ROLES);
    case '/api/admin/team':
      return page(PEOPLE.filter(({ name }) => name.toLowerCase().includes(words)));
    case '/api/admin/team/context':
      return {
        data: {
          customRolesByMember: [],
          assignableRoles: ['HEAD_LIBRARIAN', 'CLERK'],
          pendingInvites: [{ id: 'i1', email: 'nova@example.com', role: 'CLERK' }],
          invitesEnabled: true,
        },
      };
    default: {
      const person = PEOPLE.find(({ userId }) => route === `/api/admin/team/${userId}`);
      if (!person) return undefined;
      return { data: { ...person, customRoles: [], memberSince: '2026-01-02T12:00:00.000Z', lastLoginAt: null } };
    }
  }
}

const REFUSED = 'Seu plano não tem vaga para mais uma pessoa.';

const transport: RbacTransport = {
  get: <T,>(path: string) => {
    const found = answer(path);
    return found === undefined
      ? Promise.reject(Object.assign(new Error(`no answer for ${path}`), { status: 404 }))
      : Promise.resolve(found as T);
  },
  send: () => Promise.resolve({ ok: false as const, error: REFUSED, status: 402, body: { error: REFUSED } }),
};

/** The app's own navigation: which member is open, `null` on the lists. */
let open: (userId: string | null) => void = () => undefined;

const date = (iso: string): string => iso.slice(0, 10).split('-').reverse().join('/');

const { page: Page, MemberScreen } = rbacWebManifest.surface.create({
  apiBase: '/api/admin',
  tenantSlug: 'harness',
  catalog: CATALOG,
  copy: PT_BR_RBAC_WEB_COPY,
  transport,
  formatters: { date, dateTime: date },
  navigate: { member: (userId) => open(userId) },
  breadcrumbs: { roles: [{ label: 'Administração' }, { label: 'Papéis' }], team: [{ label: 'Administração' }, { label: 'Equipe' }] },
});

/** The lists, or one member with a way back: what a stack navigator does with the two. */
export function RbacView(): React.JSX.Element {
  const [member, setMember] = React.useState<string | null>(null);
  open = setMember;
  if (member === null) return <Page />;
  return (
    <Stack gap={2}>
      <Button variant="outline" onClick={() => setMember(null)} testID="rbac-back">
        Voltar à equipe
      </Button>
      <MemberScreen userId={member} />
    </Stack>
  );
}
