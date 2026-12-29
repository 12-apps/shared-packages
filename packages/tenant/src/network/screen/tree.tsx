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
import { Card, CardContent } from '@12-apps/ui/layout/Card';
import { List } from '@12-apps/ui/layout/List';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';
import { useEffect, useMemo, useRef, useState, type Dispatch, type JSX, type ReactNode, type RefObject, type SetStateAction } from 'react';

import type { TenantNetworkWebConfig } from '../react-config';
import type { TenantNetworkCopy } from './copy';
import {
  applyCreate,
  applyDelete,
  applyPatch,
  networkOf,
  networksToCreateIn,
} from './model';
import {
  buildTree,
  findNode,
  isContainer,
  rowUnitCount,
  unitsIn,
  walk,
  type TenantNetworkNode,
} from '../tree-model';
import { EditUnitPanel } from './edit-unit-panel';
import { NewUnitPanel } from './new-unit-panel';
import { EditGroupPanel, EditNetworkPanel, NewGroupPanel } from './panels';
import type { TenantNetworkPanelResult } from './panel-parts';
import { useNetworkRead, type Read, type Ready } from './use-network-read';

type Panel =
  | { readonly kind: 'new-group' }
  | { readonly kind: 'edit-group'; readonly id: string }
  | { readonly kind: 'edit-network'; readonly id: string }
  | { readonly kind: 'new-unit' }
  | { readonly kind: 'edit-unit'; readonly id: string };

const NEW_GROUP_OPEN = 'tenant-network-new-group-open';
const NEW_UNIT_OPEN = 'tenant-network-new-unit-open';
const editTestId = (id: string): string => `tenant-network-edit-${id}`;
const EDIT_KIND = { network: 'edit-network', group: 'edit-group', unit: 'edit-unit' } as const;

interface RowProps {
  readonly copy: TenantNetworkCopy;
  readonly node: TenantNetworkNode;
  readonly depth: number;
  readonly open: boolean;
  /** Whether a unit's row has its edit: only when the host turned the units on. */
  readonly unitsOn: boolean;
  readonly onToggle: () => void;
  readonly onEdit: () => void;
}

function rowDetail(copy: TenantNetworkCopy, node: TenantNetworkNode): string {
  const { place } = node;
  const count = rowUnitCount(node);
  if (count !== undefined) return copy.unitCount(count);
  return place.code ? `${place.address} · ${place.code}` : place.address;
}

function Row({ copy, node, depth, open, unitsOn, onToggle, onEdit }: RowProps): JSX.Element {
  const { place } = node;
  const unit = !isContainer(node);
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
          <Text weight={unit ? 'medium' : 'semibold'} wrapAnywhere>
            {place.name}
          </Text>
          <Text color="secondary" size="sm" wrapAnywhere>
            {rowDetail(copy, node)}
          </Text>
        </Stack>
        {place.canManage && (!unit || unitsOn) ? (
          <Button variant="text" aria-label={copy.editLabel(place.name)} onClick={onEdit} dataTestId={editTestId(place.id)}>
            {copy.edit}
          </Button>
        ) : null}
      </Box>
    </List.Item>
  );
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

/**
 * Whether focus is nowhere. The panel of a place that left the tree is not
 * drawn in the same render (`PlacePanel` finds no node), so by the time the
 * close effect runs, focus that sat inside it has fallen to the body.
 */
function focusLost(): boolean {
  const active = globalThis.document?.activeElement ?? null;
  return active === null || active === globalThis.document.body;
}

/**
 * A place's panel whose place left the tree (a live delete, or moved out of
 * what the caller reads) closes. When focus went with it, focus goes where a
 * delete sends it, from the parent the place last had (FUT-9278).
 */
function useCloseWhenGone(
  tree: readonly TenantNetworkNode[],
  panel: Panel | null,
  setPanel: (panel: Panel | null) => void,
  deletedFrom: RefObject<string | null | undefined>,
): void {
  const lastParent = useRef<string | null>(null);
  useEffect(() => {
    if (!panel || !('id' in panel)) return;
    const node = findNode(tree, panel.id);
    if (node) {
      lastParent.current = node.place.parentId;
      return;
    }
    // Focus moves only when it was lost with the panel (inside it, now gone):
    // focus the person put elsewhere is never taken by another session's act.
    if (focusLost()) deletedFrom.current = lastParent.current;
    setPanel(null);
  }, [tree, panel, setPanel, deletedFrom]);
}

function applyResult(read: Ready, result: TenantNetworkPanelResult): Ready {
  if (result.kind === 'created') return { ...read, places: applyCreate(read.places, result.place) };
  if (result.kind === 'patched') return { ...read, places: applyPatch(read.places, result.id, result.patch) };
  return { ...read, places: applyDelete(read.places, result.ids) };
}

function doneText(config: TenantNetworkWebConfig, result: TenantNetworkPanelResult): string {
  const { copy, units } = config;
  if (result.kind === 'created') {
    return result.place.kind === 'unit' && units ? units.copy.unitCreated : copy.done.created;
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

/** The panel of a place in the tree: the network's, a group's or a unit's. */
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
  return config.units ? <EditUnitPanel key={key} {...shared} network={top} unit={node} units={config.units} /> : null;
}

/** The one panel that is open, if any. */
function TreePanel({ config, tree, createIn, panel, onClose, onDone }: TreePanelProps): JSX.Element | null {
  if (!panel) return null;
  const shared = { copy: config.copy, client: config.client, onError: config.onError, onClose, onDone };
  if (panel.kind === 'new-group') {
    return <NewGroupPanel {...shared} networks={createIn} addressFor={config.addressFor} />;
  }
  if (panel.kind === 'new-unit') {
    return config.units ? <NewUnitPanel {...shared} networks={createIn} units={config.units} /> : null;
  }
  return <PlacePanel config={config} tree={tree} panel={panel} shared={shared} />;
}

/** The tree's rows, drawn in one outlined card (the FUT-1229 prototype at 390, FUT-9277). */
function TreeCard({ children }: { readonly children: ReactNode }): JSX.Element {
  return (
    <Card variant="outlined" dataTestId="tenant-network-tree-card">
      <CardContent>
        <List dataTestId="tenant-network-tree">{children}</List>
      </CardContent>
    </Card>
  );
}

interface ReadyTreeProps {
  readonly config: TenantNetworkWebConfig;
  readonly read: Ready;
  readonly setRead: Dispatch<SetStateAction<Read>>;
  readonly heading: RefObject<HTMLHeadingElement | null>;
}

function ReadyTree({ config, read, setRead, heading }: ReadyTreeProps): JSX.Element {
  const { copy } = config;
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const [panel, setPanel] = useState<Panel | null>(null);
  const root = useRef<HTMLDivElement | null>(null);
  const deletedFrom = useRef<string | null | undefined>(undefined);
  const tree = useMemo(() => buildTree(read.places), [read.places]);
  useCloseWhenGone(tree, panel, setPanel, deletedFrom);

  useEffect(() => {
    if (deletedFrom.current === undefined) return;
    focusAfterDelete(root.current, heading.current, deletedFrom.current);
    deletedFrom.current = undefined;
  });

  const units = unitsIn(tree);
  const createIn = networksToCreateIn(tree);

  const finish = (result: TenantNetworkPanelResult): void => {
    if (result.kind === 'deleted') deletedFrom.current = result.parentId;
    setPanel(null);
    setRead((current) => (current.state === 'ready' ? applyResult(current, result) : current));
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
          unitsOn={config.units !== undefined}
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
            {config.units ? (
              <Button variant="solid" onClick={() => setPanel({ kind: 'new-unit' })} dataTestId={NEW_UNIT_OPEN}>
                {config.units.copy.addUnit}
              </Button>
            ) : null}
          </Stack>
        ) : null}
      </Box>
      {read.truncated ? <Alert variant="info" description={copy.truncated} dataTestId="tenant-network-truncated" /> : null}
      {walk(tree).length === 0 ? (
        <EmptyState title={copy.emptyTitle} description={copy.emptyBody} dataTestId="tenant-network-empty" />
      ) : (
        <TreeCard>{rows(tree, 0)}</TreeCard>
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
