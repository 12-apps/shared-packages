'use client';

import { useState, type JSX } from 'react';

import { EmptyState } from '@12-apps/ui/data-display/EmptyState';
import { ErrorState } from '@12-apps/ui/data-display/ErrorState';
import { LoadingState } from '@12-apps/ui/data-display/LoadingState';

import type { GovernanceCatalog } from '../../governance';
import type { PermissionRegistry } from '../../core/types';
import type { RbacLabels } from '../labels';

import { usePlanLockedRead, type PlanLock } from './plan-locked-read';
import { RolePanel } from './role-panel';
import type { NetworkRolesCopy } from './roles-copy';
import { RolesList } from './roles-list';
import { canCreateRole, roleScope, type RoleScope } from './roles-rules';
import type { NetworkRolesPort, NetworkRolesSnapshot } from './roles-types';
import type { NetworkTeamRolesTab } from './screen';
import type { PlaceTree } from './tree';
import { useOpenedRole } from './use-opened-role';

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
  /**
   * The root plan's refusal of the read (FUT-8315), the same lock the screen's
   * `planLock` takes. Told apart, the tab draws its locked state, with no error
   * report and no "Novo papel"; absent, every refused read is a failed one.
   */
  planLock?: PlanLock;
}

/** The read roles: the list, and the panel on the role it was opened on. */
function RolesReady(props: {
  options: NetworkRolesTabOptions;
  snapshot: NetworkRolesSnapshot;
  tree: PlaceTree;
  scope: RoleScope;
  opened: ReturnType<typeof useOpenedRole>['opened'];
  onOpen: (roleId: string | null) => void;
  onClose: () => void;
  onDone: (key: number) => void;
  onLost: () => void;
}): JSX.Element {
  const { options, snapshot, tree, scope, opened } = props;
  const role = snapshot.roles.find((candidate) => candidate.id === opened?.roleId);
  return (
    <>
      <RolesList
        roles={snapshot.roles}
        tree={tree}
        scope={scope}
        copy={options.copy}
        catalogSize={options.permissions.list.length}
        onOpen={props.onOpen}
      />
      {opened && (opened.roleId === null || role) && (
        <RolePanel
          {...options}
          key={opened.key}
          role={role}
          tree={tree}
          scope={scope}
          viewer={snapshot.viewer}
          onClose={props.onClose}
          onDone={() => props.onDone(opened.key)}
          onLost={props.onLost}
        />
      )}
    </>
  );
}

/**
 * The Papéis tab, ready for {@link NetworkTeamRolesTab}: the host passes what
 * this returns as the screen's `rolesTab`, and only for who holds
 * `roles:manage` (R-Q13).
 */
export function useNetworkRolesTab(options: NetworkRolesTabOptions): NetworkTeamRolesTab {
  const { copy, port } = options;
  const { data, reload, retrying } = usePlanLockedRead(port, options.planLock);
  const { opened, open, close, closeKey } = useOpenedRole();
  const [changes, setChanges] = useState(0);
  const changed = (): void => {
    setChanges((count) => count + 1);
    void reload();
  };

  const scope = data.status === 'ready' ? roleScope(data.tree, data.snapshot.viewer) : null;

  let content: JSX.Element;
  if (data.status === 'loading' && !retrying) {
    content = <LoadingState message={copy.loading} dataTestId="network-roles-loading" />;
  } else if (data.status === 'locked') {
    content = (
      <EmptyState
        variant="action"
        title={copy.locked.title}
        description={copy.locked.body}
        primaryAction={{ label: copy.locked.action, onClick: data.upsell }}
        dataTestId="network-roles-locked"
      />
    );
  } else if (data.status !== 'ready' || scope === null) {
    content = (
      <ErrorState
        message={copy.loadFailed}
        retryLabel={copy.retry}
        onRetry={() => void reload()}
        retrying={retrying}
        dataTestId="network-roles-failed"
      />
    );
  } else {
    content = (
      <RolesReady
        options={options}
        snapshot={data.snapshot}
        tree={data.tree}
        scope={scope}
        opened={opened}
        onOpen={open}
        onClose={close}
        onDone={(key) => {
          closeKey(key);
          changed();
        }}
        onLost={changed}
      />
    );
  }

  return {
    content,
    action: scope && canCreateRole(scope) ? { label: copy.create, onClick: () => open(null) } : undefined,
    changes,
    onPeopleChange: () => void reload(),
  };
}
