'use client';

import type { JSX } from 'react';

import { Dashboard } from '@12-apps/ui/layout/Dashboard';

import type { NetworkRolesCopy } from '../network-team/roles-copy';
import { RolePanel } from '../network-team/role-panel';
import { RolesList } from '../network-team/roles-list';
import type { RoleScope } from '../network-team/roles-rules';
import type { NetworkRoleRecord } from '../network-team/roles-types';
import type { PlaceTree } from '../network-team/tree';
import { useOpenedRole } from '../network-team/use-opened-role';
import { RolesHeader, RolesScreen, useRolesGates, type RolesScreenProps } from '../roles-screen';

import type { StoreChainCopy } from './copy';
import { storeName, type StoreChainOptions } from './options';
import type { StoreChainSnapshot } from './types';
import { chainLocked, unread } from './unread';
import { useChainRead } from './use-chain-read';

/**
 * Papéis of a store in a network (T-P3, R-P8 to R-P10): the store's own roles,
 * edited here, then the chain's, only read. A store in no network, or a viewer
 * who may not see roles, gets {@link RolesScreen} untouched.
 */

type Props = RolesScreenProps & { chain: StoreChainOptions };

/** The network list's words, with this screen's two block titles. */
function listCopy(copy: StoreChainCopy, store: string): NetworkRolesCopy {
  const { base } = copy.roles;
  return {
    ...base,
    blocks: {
      ...base.blocks,
      store: { title: copy.roles.ownBlock(store), hint: '' },
      stores: { title: copy.chainSection, hint: copy.roles.chainHint },
    },
  };
}

function StoreRoles(
  props: Props & { snapshot: StoreChainSnapshot; tree: PlaceTree; reload: () => Promise<void> },
): JSX.Element {
  const { snapshot, tree, chain, reload } = props;
  const { canManage } = useRolesGates(props);
  const { opened, open, close, closeKey } = useOpenedRole();
  const store = storeName(snapshot);
  const copy = listCopy(chain.copy, store);
  const here = tree.byId.get(snapshot.storeId);
  const scope: RoleScope = { atRoot: false, stores: canManage && here ? [here] : [] };
  // Whose a role is reads from its owner, never from its level (FUT-8315 F1): the
  // store's own roles at any level, and the chain's apart from its one-store ones.
  const ownsIt = (candidate: NetworkRoleRecord) => candidate.storeId === snapshot.storeId;
  const roles = snapshot.roles.filter(
    (candidate) => ownsIt(candidate) || (candidate.storeId === undefined && candidate.level !== 'store'),
  );
  const role = roles.find((candidate) => candidate.id === opened?.roleId);
  // By where the role comes from, not by edit rights: a reader of the store's own role may
  // edit nothing, and it is still not the network's (R-P8, R-P9).
  const fromStore = role === undefined || ownsIt(role);
  return (
    <Dashboard testIdPrefix="roles-dashboard">
      {props.breadcrumb && <Dashboard.Breadcrumb items={[...props.breadcrumb]} />}
      <RolesHeader copy={props.copy} canManage={canManage} onCreate={() => open(null)} />
      <Dashboard.Body>
        <RolesList
          roles={roles}
          levels={['store', 'stores']}
          blockOf={(candidate) => (ownsIt(candidate) ? 'store' : candidate.level)}
          tree={tree}
          scope={scope}
          copy={copy}
          catalogSize={props.permissions.list.length}
          onOpen={open}
        />
        {opened && (opened.roleId === null || role) && (
          <RolePanel
            key={opened.key}
            role={role}
            tree={tree}
            scope={scope}
            viewer={{ managePlaceIds: [snapshot.storeId], ...snapshot.viewer }}
            port={chain.port}
            copy={copy}
            permissions={props.permissions}
            governance={props.governance}
            labels={props.labels}
            defaultPermissions={chain.defaultPermissions}
            notify={chain.notify}
            note={
              fromStore
                ? chain.copy.roles.onlyInStore(store)
                : chain.copy.roles.askContact(snapshot.rolesContact, store)
            }
            onClose={close}
            onDone={() => {
              closeKey(opened.key);
              void reload();
            }}
            onLost={() => void reload()}
          />
        )}
      </Dashboard.Body>
    </Dashboard>
  );
}

function ChainRoles(props: Props): JSX.Element {
  const { chain } = props;
  const { data, reload } = useChainRead(chain);
  if (data.status === 'ready' && data.snapshot) {
    return <StoreRoles {...props} snapshot={data.snapshot} tree={data.tree} reload={reload} />;
  }
  // Today's screen never waits for the chain (FUT-8315 F3): while it reads, with no
  // network, a failed read, the retry after one and a plan that lacks it.
  return (
    <>
      <RolesScreen {...props} />
      {data.status === 'locked'
        ? chainLocked(chain.copy, data.upsell)
        : data.status !== 'ready' && unread(data.status === 'failed', chain.copy, reload)}
    </>
  );
}

export function StoreRolesScreen(props: Props): JSX.Element {
  const { canView } = useRolesGates(props);
  // Today's screen says "not found" to who may not see roles; nothing is read for them.
  return canView ? <ChainRoles {...props} /> : <RolesScreen {...props} />;
}
