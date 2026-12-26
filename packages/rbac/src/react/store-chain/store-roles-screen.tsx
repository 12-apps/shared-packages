'use client';

import { useState, type JSX } from 'react';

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

interface Ready {
  snapshot: StoreChainSnapshot;
  tree: PlaceTree;
}

/** The two blocks and the open role, under {@link ChainFrame}'s header. */
function StoreRoles(
  props: Props &
    Ready & { reload: () => Promise<void>; canManage: boolean; opened: ReturnType<typeof useOpenedRole> },
): JSX.Element {
  const { snapshot, tree, chain, reload, canManage } = props;
  const { opened, open, close, closeKey } = props.opened;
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
    <>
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
    </>
  );
}

/**
 * A store's Papéis while the chain read is out and once it is in (FUT-8315 F6):
 * the breadcrumb, the header and "Novo papel" are the same nodes throughout, and
 * only the body goes from one skeleton to the two blocks.
 */
function ChainFrame(props: Props & { reload: () => Promise<void>; ready?: Ready }): JSX.Element {
  const { canManage } = useRolesGates(props);
  const opened = useOpenedRole();
  return (
    <Dashboard testIdPrefix="roles-dashboard">
      {props.breadcrumb && <Dashboard.Breadcrumb items={[...props.breadcrumb]} />}
      {/* While the read is out the answer may swap this frame for today's screen,
          and a dialog opened here would go with it: "Novo papel" waits until the
          read answers (FUT-8315 F1-R4). */}
      <RolesHeader
        copy={props.copy}
        canManage={canManage}
        onCreate={() => opened.open(null)}
        pending={!props.ready}
      />
      <Dashboard.Body>
        {props.ready ? (
          <StoreRoles {...props} {...props.ready} canManage={canManage} opened={opened} />
        ) : (
          unread(false, props.chain.copy, props.reload)
        )}
      </Dashboard.Body>
    </Dashboard>
  );
}

function ChainRoles(props: Props): JSX.Element {
  const { chain } = props;
  const { data, reload } = useChainRead(chain);
  // Once a read failed, today's screen is up: its retry keeps it there rather than
  // trade it for the frame, which would draw the page again (FUT-8315 F3).
  const [fellBack, setFellBack] = useState(false);
  if (data.status === 'failed' && !fellBack) setFellBack(true);
  if (data.status === 'ready' && data.snapshot) {
    return <ChainFrame {...props} reload={reload} ready={{ snapshot: data.snapshot, tree: data.tree }} />;
  }
  if (data.status === 'loading' && !fellBack) return <ChainFrame {...props} reload={reload} />;
  // Today's screen, with "Da rede"'s state under it: no network, a failed read, the
  // retry after one and a plan that lacks it.
  return (
    <>
      <RolesScreen {...props} />
      {data.status === 'locked'
        ? chainLocked(chain.copy, data.upsell)
        : data.status !== 'ready' &&
          unread(data.status === 'failed', chain.copy, reload, fellBack && data.status === 'loading')}
    </>
  );
}

export function StoreRolesScreen(props: Props): JSX.Element {
  const { canView } = useRolesGates(props);
  // Today's screen says "not found" to who may not see roles; nothing is read for them.
  return canView ? <ChainRoles {...props} /> : <RolesScreen {...props} />;
}
