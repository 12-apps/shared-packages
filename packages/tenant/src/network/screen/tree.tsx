/**
 * The network's tree: its read and its states, the rows opening and closing
 * in place, the toolbar's "new group", and the panel that is open. Every act
 * is applied to the tree from its answer (no re-read) and told through the
 * host's toast; after a delete, focus lands on what is left where the group
 * sat, never on the page.
 */
import { Alert } from '@12-apps/ui/data-display/Alert';
import { EmptyState } from '@12-apps/ui/data-display/EmptyState';
import { ErrorState } from '@12-apps/ui/data-display/ErrorState';
import { LoadingState } from '@12-apps/ui/data-display/LoadingState';
import { Button } from '@12-apps/ui/form/Button';
import { Icon } from '@12-apps/ui/icons';
import { Box } from '@12-apps/ui/layout/Box';
import { List } from '@12-apps/ui/layout/List';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';
import { useCallback, useEffect, useMemo, useRef, useState, type JSX, type RefObject } from 'react';

import type { TenantNetworkTreePlace } from '../client-types';
import type { TenantNetworkWebConfig } from '../react';
import type { TenantNetworkCopy } from './copy';
import {
  applyCreate,
  applyDelete,
  applyPatch,
  buildTree,
  findNode,
  networkOf,
  networksToCreateIn,
  walk,
  type TenantNetworkNode,
} from './model';
import { EditStorePanel } from './edit-store-panel';
import { NewStorePanel } from './new-store-panel';
import { EditGroupPanel, EditNetworkPanel, NewGroupPanel } from './panels';
import { refusalText, type TenantNetworkPanelResult } from './panel-parts';

type Read =
  | { readonly state: 'loading' }
  | { readonly state: 'failed'; readonly message: string; readonly retry: boolean }
  | { readonly state: 'ready'; readonly places: readonly TenantNetworkTreePlace[]; readonly truncated: boolean };

type Ready = Extract<Read, { state: 'ready' }>;

type Panel =
  | { readonly kind: 'new-group' }
  | { readonly kind: 'edit-group'; readonly id: string }
  | { readonly kind: 'edit-network'; readonly id: string }
  | { readonly kind: 'new-store' }
  | { readonly kind: 'edit-store'; readonly id: string };

const NEW_GROUP_OPEN = 'tenant-network-new-group-open';
const NEW_STORE_OPEN = 'tenant-network-new-store-open';
const editTestId = (id: string): string => `tenant-network-edit-${id}`;
const EDIT_KIND = { network: 'edit-network', group: 'edit-group', unit: 'edit-store' } as const;

interface RowProps {
  readonly copy: TenantNetworkCopy;
  readonly node: TenantNetworkNode;
  readonly depth: number;
  readonly open: boolean;
  /** Whether a store's row has its edit: only when the host turned the stores on. */
  readonly storesOn: boolean;
  readonly onToggle: () => void;
  readonly onEdit: () => void;
}

function rowDetail(copy: TenantNetworkCopy, node: TenantNetworkNode): string {
  const { place } = node;
  if (place.kind !== 'unit') return copy.unitCount(node.units);
  return place.code ? `${place.address} · ${place.code}` : place.address;
}

function Row({ copy, node, depth, open, storesOn, onToggle, onEdit }: RowProps): JSX.Element {
  const { place } = node;
  const unit = place.kind === 'unit';
  return (
    <List.Item bordered="bottom" py={1} dataTestId={`tenant-network-row-${place.id}`}>
      <Box direction="row" align="center" gap={1} pl={depth * 3}>
        {unit ? (
          <Box width={40} shrink={0} />
        ) : (
          <Button
            variant="ghost"
            color="neutral"
            size="sm"
            aria-label={copy.toggle(place.name)}
            aria-expanded={open}
            onClick={onToggle}
            icon={<Icon name={open ? 'ExpandMore' : 'ChevronRight'} />}
            dataTestId={`tenant-network-toggle-${place.id}`}
          />
        )}
        <Stack gap={0} grow={1} minWidth={0}>
          <Text weight={unit ? 'normal' : 'semibold'} wrapAnywhere>
            {place.name}
          </Text>
          <Text color="secondary" size="sm" wrapAnywhere>
            {rowDetail(copy, node)}
          </Text>
        </Stack>
        {place.canManage && (!unit || storesOn) ? (
          <Button variant="text" aria-label={copy.editLabel(place.name)} onClick={onEdit} dataTestId={editTestId(place.id)}>
            {copy.edit}
          </Button>
        ) : null}
      </Box>
    </List.Item>
  );
}

/** The tree's read: loading, failed (with or without a retry), or ready. */
function useNetworkRead(config: TenantNetworkWebConfig): [Read, (next: Read) => void, () => Promise<void>] {
  const { copy, client } = config;
  const [read, setRead] = useState<Read>({ state: 'loading' });
  const load = useCallback(async (): Promise<void> => {
    setRead({ state: 'loading' });
    try {
      const answer = await client.readTree();
      if (answer.ok) {
        setRead({ state: 'ready', places: answer.data.places, truncated: answer.data.truncated });
      } else if (answer.status === 403) {
        setRead({ state: 'failed', message: copy.readForbidden, retry: false });
      } else {
        setRead({ state: 'failed', message: answer.status >= 500 ? copy.readFailed : refusalText(copy, answer), retry: true });
      }
    } catch (error) {
      config.onError(error, 'tenant-network.read');
      setRead({ state: 'failed', message: copy.refusals.lost, retry: true });
    }
  }, [config, client, copy]);
  useEffect(() => {
    void load();
  }, [load]);
  return [read, setRead, load];
}

/**
 * Where focus goes once a deleted group's panel is gone (its opener went with
 * it): the "Editar" of the row it sat in, else "Novo grupo", else the heading.
 */
function focusAfterDelete(root: HTMLElement | null, heading: HTMLElement | null, parentId: string | null): void {
  const byTestId = (id: string): HTMLElement | undefined =>
    Array.from(root?.querySelectorAll<HTMLElement>('[data-testid]') ?? []).find((el) => el.dataset.testid === id);
  const target = (parentId === null ? undefined : byTestId(editTestId(parentId))) ?? byTestId(NEW_GROUP_OPEN) ?? heading;
  target?.focus();
}

function applyResult(read: Ready, result: TenantNetworkPanelResult): Ready {
  if (result.kind === 'created') return { ...read, places: applyCreate(read.places, result.place) };
  if (result.kind === 'patched') return { ...read, places: applyPatch(read.places, result.id, result.patch) };
  return { ...read, places: applyDelete(read.places, result.ids) };
}

function doneText(config: TenantNetworkWebConfig, result: TenantNetworkPanelResult): string {
  const { copy, stores } = config;
  if (result.kind === 'created') {
    return result.place.kind === 'unit' && stores ? stores.copy.storeCreated : copy.done.created;
  }
  if (result.kind === 'deleted') return copy.done.deleted;
  return result.patch.parentId !== undefined ? copy.done.moved : copy.done.saved;
}

interface TreePanelProps {
  readonly config: TenantNetworkWebConfig;
  readonly tree: readonly TenantNetworkNode[];
  readonly createIn: readonly TenantNetworkNode[];
  readonly panel: Panel | null;
  readonly onClose: () => void;
  readonly onDone: (result: TenantNetworkPanelResult) => void;
}

type SharedProps = Pick<TreePanelProps, 'onClose' | 'onDone'> & {
  readonly copy: TenantNetworkCopy;
  readonly client: TenantNetworkWebConfig['client'];
  readonly onError: TenantNetworkWebConfig['onError'];
};

/** The panel of a place in the tree: the network's, a group's or a store's. */
function PlacePanel(props: {
  readonly config: TenantNetworkWebConfig;
  readonly tree: readonly TenantNetworkNode[];
  readonly panel: Extract<Panel, { id: string }>;
  readonly shared: SharedProps;
}): JSX.Element | null {
  const { config, tree, panel, shared } = props;
  const node = findNode(tree, panel.id);
  const top = node ? networkOf(tree, node.place.id) : undefined;
  if (!node || !top) return null;
  const key = node.place.id;
  if (panel.kind === 'edit-network') return <EditNetworkPanel key={key} {...shared} network={node} />;
  if (panel.kind === 'edit-group') return <EditGroupPanel key={key} {...shared} network={top} group={node} />;
  return config.stores ? <EditStorePanel key={key} {...shared} network={top} store={node} stores={config.stores} /> : null;
}

/** The one panel that is open, if any. */
function TreePanel({ config, tree, createIn, panel, onClose, onDone }: TreePanelProps): JSX.Element | null {
  if (!panel) return null;
  const shared = { copy: config.copy, client: config.client, onError: config.onError, onClose, onDone };
  if (panel.kind === 'new-group') {
    return <NewGroupPanel {...shared} networks={createIn} addressFor={config.addressFor} />;
  }
  if (panel.kind === 'new-store') {
    return config.stores ? <NewStorePanel {...shared} networks={createIn} stores={config.stores} /> : null;
  }
  return <PlacePanel config={config} tree={tree} panel={panel} shared={shared} />;
}

interface ReadyTreeProps {
  readonly config: TenantNetworkWebConfig;
  readonly read: Ready;
  readonly setRead: (next: Read) => void;
  readonly heading: RefObject<HTMLHeadingElement | null>;
}

function ReadyTree({ config, read, setRead, heading }: ReadyTreeProps): JSX.Element {
  const { copy } = config;
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const [panel, setPanel] = useState<Panel | null>(null);
  const root = useRef<HTMLDivElement | null>(null);
  const deletedFrom = useRef<string | null | undefined>(undefined);
  const tree = useMemo(() => buildTree(read.places), [read.places]);

  useEffect(() => {
    if (deletedFrom.current === undefined) return;
    focusAfterDelete(root.current, heading.current, deletedFrom.current);
    deletedFrom.current = undefined;
  });

  const units = tree.reduce((sum, top) => sum + top.units, 0);
  const createIn = networksToCreateIn(tree);

  const finish = (result: TenantNetworkPanelResult): void => {
    if (result.kind === 'deleted') deletedFrom.current = result.parentId;
    setPanel(null);
    setRead(applyResult(read, result));
    config.notify(doneText(config, result));
  };

  const rows = (nodes: readonly TenantNetworkNode[], depth: number): JSX.Element[] =>
    nodes.flatMap((node) => {
      const { id, kind } = node.place;
      const open = !closed.has(id);
      const toggle = (): void => {
        const next = new Set(closed);
        if (open) next.add(id);
        else next.delete(id);
        setClosed(next);
      };
      const edit = (): void => setPanel({ kind: EDIT_KIND[kind], id });
      return [
        <Row
          key={id}
          copy={copy}
          node={node}
          depth={depth}
          open={open}
          storesOn={config.stores !== undefined}
          onToggle={toggle}
          onEdit={edit}
        />,
        ...(open ? rows(node.children, depth + 1) : []),
      ];
    });

  return (
    <Stack gap={2} ref={root}>
      <Box direction="row" align="center" justify="between" gap={2} wrap>
        <Text color="secondary" dataTestId="tenant-network-units">
          {copy.unitCount(units)}
        </Text>
        {createIn.length > 0 ? (
          <Stack direction="row" gap={1} wrap>
            <Button variant="outline" onClick={() => setPanel({ kind: 'new-group' })} dataTestId={NEW_GROUP_OPEN}>
              {copy.newGroup}
            </Button>
            {config.stores ? (
              <Button variant="solid" onClick={() => setPanel({ kind: 'new-store' })} dataTestId={NEW_STORE_OPEN}>
                {config.stores.copy.addStore}
              </Button>
            ) : null}
          </Stack>
        ) : null}
      </Box>
      {read.truncated ? <Alert variant="info" description={copy.truncated} dataTestId="tenant-network-truncated" /> : null}
      {walk(tree).length === 0 ? (
        <EmptyState title={copy.emptyTitle} description={copy.emptyBody} dataTestId="tenant-network-empty" />
      ) : (
        <List dataTestId="tenant-network-tree">{rows(tree, 0)}</List>
      )}
      <TreePanel config={config} tree={tree} createIn={createIn} panel={panel} onClose={() => setPanel(null)} onDone={finish} />
    </Stack>
  );
}

interface NetworkTreeProps {
  readonly config: TenantNetworkWebConfig;
  /** The screen's heading: where focus goes when nothing else is left. */
  readonly heading: RefObject<HTMLHeadingElement | null>;
}

export function NetworkTree({ config, heading }: NetworkTreeProps): JSX.Element {
  const { copy } = config;
  const [read, setRead, load] = useNetworkRead(config);
  if (read.state === 'loading') {
    return <LoadingState message={copy.loading} dataTestId="tenant-network-loading" />;
  }
  if (read.state === 'failed') {
    return (
      <ErrorState
        message={read.message}
        onRetry={read.retry ? () => void load() : undefined}
        retryLabel={read.retry ? copy.retry : undefined}
        dataTestId="tenant-network-error"
      />
    );
  }
  return <ReadyTree config={config} read={read} setRead={setRead} heading={heading} />;
}
