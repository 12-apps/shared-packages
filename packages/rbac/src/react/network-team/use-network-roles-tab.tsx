'use client';

import { useRef, useState, type JSX } from 'react';

import { ErrorState } from '@12-apps/ui/data-display/ErrorState';
import { LoadingState } from '@12-apps/ui/data-display/LoadingState';

import type { GovernanceCatalog } from '../../governance';
import type { PermissionRegistry } from '../../core/types';
import type { RbacLabels } from '../labels';

import { RolePanel } from './role-panel';
import type { NetworkRolesCopy } from './roles-copy';
import { RolesList } from './roles-list';
import { canCreateRole, roleScope } from './roles-rules';
import type { NetworkRolesPort } from './roles-types';
import type { NetworkTeamRolesTab } from './screen';
import { useNetworkLoad } from './use-network-load';

export interface NetworkRolesTabOptions {
  port: NetworkRolesPort;
  copy: NetworkRolesCopy;
  /** The host's permission catalog and its rules, as the store's role form takes them. */
  permissions: Pick<PermissionRegistry<string>, 'list' | 'kind'>;
  governance: Pick<GovernanceCatalog, 'ownerPermissions' | 'sodPairs'>;
  labels: RbacLabels;
  /** Ticked from the start in a new role ("see orders", C-P2). */
  defaultPermissions: readonly string[];
  /** The host's short floating message after an act. */
  notify: (message: string) => void;
}

/** The role the panel is on (null composes one), and a new key per opening. */
interface Opened {
  roleId: string | null;
  key: number;
}

/**
 * The Papéis tab, ready for {@link NetworkTeamRolesTab}: the host passes what
 * this returns as the screen's `rolesTab`, and only for who holds
 * `roles:manage` (R-Q13).
 */
export function useNetworkRolesTab(options: NetworkRolesTabOptions): NetworkTeamRolesTab {
  const { copy, port } = options;
  const { data, reload } = useNetworkLoad(port);
  const [opened, setOpened] = useState<Opened | null>(null);
  const [changes, setChanges] = useState(0);
  const openings = useRef(0);
  const open = (roleId: string | null): void => {
    openings.current += 1;
    setOpened({ roleId, key: openings.current });
  };
  const changed = (): void => {
    setChanges((count) => count + 1);
    void reload();
  };

  const scope = data.status === 'ready' ? roleScope(data.tree, data.snapshot.viewer) : null;

  let content: JSX.Element;
  if (data.status === 'loading') {
    content = <LoadingState message={copy.loading} dataTestId="network-roles-loading" />;
  } else if (data.status === 'failed' || scope === null) {
    content = (
      <ErrorState
        message={copy.loadFailed}
        retryLabel={copy.retry}
        onRetry={() => void reload()}
        dataTestId="network-roles-failed"
      />
    );
  } else {
    const role = data.snapshot.roles.find((candidate) => candidate.id === opened?.roleId);
    content = (
      <>
        <RolesList
          roles={data.snapshot.roles}
          tree={data.tree}
          scope={scope}
          copy={copy}
          catalogSize={options.permissions.list.length}
          onOpen={open}
        />
        {opened && (opened.roleId === null || role) && (
          <RolePanel
            {...options}
            key={opened.key}
            role={role}
            tree={data.tree}
            scope={scope}
            viewer={data.snapshot.viewer}
            onClose={() => setOpened(null)}
            onDone={() => {
              // A write that lands after its panel was closed must not close the next one.
              const { key } = opened;
              setOpened((current) => (current?.key === key ? null : current));
              changed();
            }}
            onLost={changed}
          />
        )}
      </>
    );
  }

  return {
    content,
    action: scope && canCreateRole(scope) ? { label: copy.create, onClick: () => open(null) } : undefined,
    changes,
    onPeopleChange: () => void reload(),
  };
}
