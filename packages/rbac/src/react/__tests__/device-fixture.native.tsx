import { render } from '@testing-library/react';
import type { ReactNode } from 'react';

import { UiProvider } from '@12-apps/ui/provider';
import { PortalHost } from '@12-apps/ui/utility/Portal';
import { StorageProvider, type UiStorage } from '@12-apps/ui/utility/Storage';

import { DEMO_CATALOG } from '../../__tests__/demo-catalog';
import { createWebRbac, type RbacWebConfig, type WebRbac } from '../device';
import { PT_BR_RBAC_WEB_COPY } from '../pt-BR';
import type { RbacRefusal, RbacTransport } from '../transport';

/** The published surface on a device, over a server that answers from memory and logs what it was asked. */

const PAGINATION = { total: 2, page: 1, pageSize: 20, pageCount: 1, hasNextPage: false };
const member = (userId: string, name: string) => ({
  userId,
  role: 'CLERK',
  email: `${userId}@example.com`,
  name,
  image: null,
  active: true,
  status: 'ENABLED',
});
const ROLES = [
  { id: 'r1', name: 'Voluntário', description: null, permissions: ['copies:read'], kind: 'CUSTOM', locked: false },
];

export const REFUSED: RbacRefusal = { error: 'Sem vagas.', status: 402, body: { error: 'Sem vagas.' } };

export interface DeviceHost extends WebRbac {
  /** Every path read, in order. */
  asked: string[];
  /** Every write: method and path. */
  sent: string[];
  /** The server itself, for a test that answers some of it on its own. */
  transport: RbacTransport;
}

function answer(asked: string): unknown {
  const [route] = asked.split('?');
  if (route === '/api/admin/permissions') {
    return { data: { permissions: ['team:read', 'team:manage', 'roles:read', 'roles:manage'] } };
  }
  if (route === '/api/admin/team') {
    return { data: [member('u-ana', 'Ana Prado'), member('u-bia', 'Bia Nunes')], pagination: PAGINATION };
  }
  if (route === '/api/admin/team/context') {
    return {
      data: {
        customRolesByMember: [],
        assignableRoles: ['HEAD_LIBRARIAN', 'CLERK'],
        pendingInvites: [],
        invitesEnabled: true,
      },
    };
  }
  if (route === '/api/admin/team/u-ana') {
    return {
      data: { ...member('u-ana', 'Ana Prado'), customRoles: [], memberSince: '2026-01-02T00:00:00.000Z', lastLoginAt: null },
    };
  }
  if (route === '/api/admin/roles') return { data: ROLES, pagination: { ...PAGINATION, total: 1 } };
  return undefined;
}

export function device(config: Partial<RbacWebConfig> = {}): DeviceHost {
  const asked: string[] = [];
  const sent: string[] = [];
  const transport: RbacTransport = {
    get: async <T,>(path: string): Promise<T> => {
      asked.push(path);
      const found = answer(path);
      if (found === undefined) throw Object.assign(new Error(`no answer for ${path}`), { status: 404 });
      return found as T;
    },
    send: async (path, method) => {
      sent.push(`${method} ${path}`);
      return { ok: false, ...REFUSED };
    },
  };
  const surface = createWebRbac({
    apiBase: '/api/admin',
    tenantSlug: 'biblioteca',
    catalog: DEMO_CATALOG,
    copy: PT_BR_RBAC_WEB_COPY,
    transport,
    formatters: { date: (iso) => iso.slice(0, 10), dateTime: (iso) => iso.slice(0, 16) },
    ...config,
  } as RbacWebConfig);
  return { ...surface, asked, sent, transport };
}

function memory(): UiStorage {
  const kept = new Map<string, string>();
  return {
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => void kept.set(key, value),
    removeItem: (key) => void kept.delete(key),
  };
}

/** `node` inside what an app puts at its root. No router: the point of the entry. */
export function mount(node: ReactNode) {
  return render(
    <UiProvider>
      <StorageProvider binding={memory()}>
        <PortalHost>{node}</PortalHost>
      </StorageProvider>
    </UiProvider>,
  );
}
