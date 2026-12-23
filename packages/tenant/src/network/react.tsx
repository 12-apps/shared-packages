/**
 * `createWebTenantNetwork(config) → { NetworkScreen }` — the network's screen,
 * adopted through the wiring's `surface` capability.
 *
 * The tree of the network at any depth (the network, its groups, its units),
 * each row opening and closing in place, and the panels that change it: a
 * new group, a group's name and place and delete, the network's name. Every
 * act is one call to the host's client, applied to the tree from its answer
 * (no re-read) and told through the host's toast.
 *
 * What the host gives: the flag (`isEnabled()` false renders nothing), every
 * word (`copy`, no default), the client that reaches the network endpoints,
 * its toast (`notify`), and the address a new group gets (`addressFor`: a
 * place needs one, and the address scheme is the host's). Each control shows
 * only where the caller may act: a permission AT the place (`canManage`),
 * never a role (ADR 0117).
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
import { Heading } from '@12-apps/ui/typography/Heading';
import { Text } from '@12-apps/ui/typography/Text';
import { useCallback, useEffect, useMemo, useState, type JSX } from 'react';

import { TenantConfigError } from '../validate';
import type { TenantNetworkClient, TenantNetworkTreePlace } from './client-types';
import { assertNetworkCopy, type TenantNetworkCopy } from './screen/copy';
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
} from './screen/model';
import {
  EditGroupPanel,
  EditNetworkPanel,
  NewGroupPanel,
  refusalText,
  type TenantNetworkPanelResult,
} from './screen/panels';

export type * from './client-types';
export type { TenantNetworkCopy, TenantNetworkDoneCopy, TenantNetworkRefusalCopy } from './screen/copy';

export interface TenantNetworkWebConfig {
  /** The closed feature flag, read by the host on every render. `false` hides the screen. */
  isEnabled(): boolean;
  /** Every word the screen shows. */
  copy: TenantNetworkCopy;
  /** The network endpoints, through the host's own fetch and session. */
  client: TenantNetworkClient;
  /** The host's own toast (`role="status"`), told after each act. */
  notify(message: string): void;
  /** The address a new group gets, from its name and the place it sits in. */
  addressFor(input: { readonly name: string; readonly parent: TenantNetworkTreePlace }): string;
  /**
   * The host's error reporter: a client call that threw (the connection, or a
   * bug) reaches it with where it happened, then the screen says the
   * connection was lost. Never swallowed.
   */
  onError(error: unknown, context: string): void;
}

export interface TenantNetworkSurface {
  NetworkScreen: () => JSX.Element | null;
}

function assertWebConfig(config: TenantNetworkWebConfig): void {
  if (config === null || typeof config !== 'object') {
    throw new TenantConfigError('network', 'is required');
  }
  for (const key of ['isEnabled', 'notify', 'addressFor', 'onError'] as const) {
    if (typeof config[key] !== 'function') throw new TenantConfigError(`network.${key}`, 'must be a function');
  }
  assertNetworkCopy(config.copy, 'network.copy');
  const client: unknown = config.client;
  if (client === null || typeof client !== 'object') {
    throw new TenantConfigError('network.client', 'is required and missing');
  }
  for (const method of ['readTree', 'writePlaces', 'deletePlace'] as const) {
    if (typeof (client as Record<string, unknown>)[method] !== 'function') {
      throw new TenantConfigError(`network.client.${method}`, 'must be a function');
    }
  }
}

type Read =
  | { readonly state: 'loading' }
  | { readonly state: 'failed'; readonly message: string; readonly retry: boolean }
  | { readonly state: 'ready'; readonly places: readonly TenantNetworkTreePlace[]; readonly truncated: boolean };

type Panel =
  | { readonly kind: 'new-group' }
  | { readonly kind: 'edit-group'; readonly id: string }
  | { readonly kind: 'edit-network'; readonly id: string };

interface RowProps {
  readonly copy: TenantNetworkCopy;
  readonly node: TenantNetworkNode;
  readonly depth: number;
  readonly open: boolean;
  readonly onToggle: () => void;
  readonly onEdit: () => void;
}

function Row({ copy, node, depth, open, onToggle, onEdit }: RowProps): JSX.Element {
  const { place } = node;
  const unit = place.kind === 'unit';
  const detail = unit
    ? place.code
      ? `${place.address} · ${place.code}`
      : place.address
    : copy.unitCount(node.units);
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
            {detail}
          </Text>
        </Stack>
        {!unit && place.canManage ? (
          <Button
            variant="text"
            aria-label={copy.editLabel(place.name)}
            onClick={onEdit}
            dataTestId={`tenant-network-edit-${place.id}`}
          >
            {copy.edit}
          </Button>
        ) : null}
      </Box>
    </List.Item>
  );
}

export function createWebTenantNetwork(config: TenantNetworkWebConfig): TenantNetworkSurface {
  assertWebConfig(config);
  const { copy, client } = config;

  function NetworkTree(): JSX.Element {
    const [read, setRead] = useState<Read>({ state: 'loading' });
    const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
    const [panel, setPanel] = useState<Panel | null>(null);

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
    }, []);

    useEffect(() => {
      void load();
    }, [load]);

    const places = read.state === 'ready' ? read.places : [];
    const tree = useMemo(() => buildTree(places), [places]);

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

    const units = tree.reduce((sum, top) => sum + top.units, 0);
    const createIn = networksToCreateIn(tree);

    const finish = (result: TenantNetworkPanelResult): void => {
      setPanel(null);
      if (result.kind === 'created') {
        setRead({ ...read, places: applyCreate(read.places, result.place) });
        config.notify(copy.done.created);
      } else if (result.kind === 'patched') {
        setRead({ ...read, places: applyPatch(read.places, result.id, result.patch) });
        config.notify(result.patch.parentId !== undefined ? copy.done.moved : copy.done.saved);
      } else {
        setRead({ ...read, places: applyDelete(read.places, result.ids) });
        config.notify(copy.done.deleted);
      }
    };

    const rows = (nodes: readonly TenantNetworkNode[], depth: number): JSX.Element[] =>
      nodes.flatMap((node) => {
        const open = !closed.has(node.place.id);
        const toggle = (): void => {
          const next = new Set(closed);
          if (open) next.add(node.place.id);
          else next.delete(node.place.id);
          setClosed(next);
        };
        const edit = (): void =>
          setPanel(
            node.place.kind === 'network'
              ? { kind: 'edit-network', id: node.place.id }
              : { kind: 'edit-group', id: node.place.id },
          );
        return [
          <Row key={node.place.id} copy={copy} node={node} depth={depth} open={open} onToggle={toggle} onEdit={edit} />,
          ...(open ? rows(node.children, depth + 1) : []),
        ];
      });

    const panelNode = panel && panel.kind !== 'new-group' ? findNode(tree, panel.id) : undefined;
    const panelNetwork = panelNode ? networkOf(tree, panelNode.place.id) : undefined;

    return (
      <Stack gap={2}>
        <Box direction="row" align="center" justify="between" gap={2} wrap>
          <Text color="secondary" dataTestId="tenant-network-units">
            {copy.unitCount(units)}
          </Text>
          {createIn.length > 0 ? (
            <Button variant="outline" onClick={() => setPanel({ kind: 'new-group' })} dataTestId="tenant-network-new-group-open">
              {copy.newGroup}
            </Button>
          ) : null}
        </Box>
        {read.truncated ? <Alert variant="info" description={copy.truncated} dataTestId="tenant-network-truncated" /> : null}
        {walk(tree).length === 0 ? (
          <EmptyState title={copy.emptyTitle} description={copy.emptyBody} dataTestId="tenant-network-empty" />
        ) : (
          <List dataTestId="tenant-network-tree">{rows(tree, 0)}</List>
        )}
        {panel?.kind === 'new-group' ? (
          <NewGroupPanel
            copy={copy}
            client={client}
            onError={config.onError}
            networks={createIn}
            addressFor={config.addressFor}
            onClose={() => setPanel(null)}
            onDone={finish}
          />
        ) : null}
        {panel?.kind === 'edit-group' && panelNode && panelNetwork ? (
          <EditGroupPanel
            key={panelNode.place.id}
            copy={copy}
            client={client}
            onError={config.onError}
            network={panelNetwork}
            group={panelNode}
            onClose={() => setPanel(null)}
            onDone={finish}
          />
        ) : null}
        {panel?.kind === 'edit-network' && panelNode ? (
          <EditNetworkPanel
            key={panelNode.place.id}
            copy={copy}
            client={client}
            onError={config.onError}
            network={panelNode}
            onClose={() => setPanel(null)}
            onDone={finish}
          />
        ) : null}
      </Stack>
    );
  }

  function NetworkScreen(): JSX.Element | null {
    if (!config.isEnabled()) return null;
    return (
      <Box component="section" dataTestId="tenant-network">
        <Stack gap={2}>
          <Heading level="h1">{copy.heading}</Heading>
          <NetworkTree />
        </Stack>
      </Box>
    );
  }
  return { NetworkScreen };
}
