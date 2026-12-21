import type { JSX } from 'react';

import { Chip } from '@12-apps/ui/data-display/Chip';
import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import { List } from '@12-apps/ui/layout/List';
import { CardKebab, type DropdownMenuItem } from '@12-apps/ui/navigation/DropdownMenu';
import { Text } from '@12-apps/ui/typography/Text';

import type { MarketplaceConnectionsCopy } from './copy';
import { awaitsMerchant, credentialsRefused, isLive, seenDay } from './connection-state';
import { ProviderMark } from './provider-mark';
import type { MarketplaceConnectionView, MarketplaceProviderState, MarketplaceWebConfig } from './web-config';

export interface ConnectionsCardProps {
  tenantSlug: string;
  /** Every connection the host read, the archived ones included. */
  connections: readonly MarketplaceConnectionView[];
  /** Whether each marketplace is configured on this host: an unconfigured one is "Em breve". */
  providers: readonly MarketplaceProviderState[];
  /** Conectar, Editar conexão, Reconectar and Escolher a loja: the host opens its connect flow. */
  onConnect: (provider: string) => void;
  /** The row's integration address is on the clipboard. */
  onCopied: () => void;
  onDisconnect: (provider: string) => void;
}

/**
 * "Conexões": one row per configured marketplace, in the config's order —
 * Conectar, or connected with its store id, its last event, the copy of its
 * integration address and ⋮ (Editar conexão or Reconectar, Desconectar). With
 * nothing connected the first Conectar that can work is the solid one, the
 * screen's one obvious next step.
 */
export function BoundConnectionsCard({
  config,
  tenantSlug,
  connections,
  providers,
  onConnect,
  onCopied,
  onDisconnect,
}: ConnectionsCardProps & { config: MarketplaceWebConfig }): JSX.Element {
  const words = config.useCopy();
  const copy = words.connections;
  const { Frame } = config;
  const byProvider = new Map(connections.map((row) => [row.provider, row]));
  const none = !config.providers.some((provider) => isLive(byProvider.get(provider.id)));
  const configured = (provider: string): boolean => providers.some((row) => row.provider === provider && row.configured);
  // With nothing connected, the first Conectar that can work is the screen's one solid step.
  const firstReady = config.providers.find((provider) => configured(provider.id))?.id;
  const lede = none ? (
    <Text variant="body" size="sm" color="secondary" as="p">
      {copy.noneConnected}
    </Text>
  ) : null;
  return (
    <Frame titleId="marketplace-connections-title" title={copy.title} lede={lede} dataTestId="marketplace-connections">
      <List>
        {config.providers.map((provider, index) => (
          <List.Item key={provider.id}>
            <ConnectionRow
              config={config}
              tenantSlug={tenantSlug}
              provider={provider}
              first={index === 0}
              connection={byProvider.get(provider.id)}
              configured={configured(provider.id)}
              solid={none && provider.id === firstReady}
              onConnect={() => onConnect(provider.id)}
              onCopied={onCopied}
              onDisconnect={() => onDisconnect(provider.id)}
            />
          </List.Item>
        ))}
      </List>
      {none ? null : (
        <Box mt={1.5}>
          <Text variant="caption" fade={false} color="secondary" as="p" dataTestId="marketplace-connections-permission">
            {copy.permission}
          </Text>
        </Box>
      )}
    </Frame>
  );
}

/** One marketplace's row: its mark, its name and state, its sentence or meta, and its actions. */
function ConnectionRow({
  config,
  tenantSlug,
  provider,
  first,
  connection,
  configured,
  solid,
  onConnect,
  onCopied,
  onDisconnect,
}: {
  config: MarketplaceWebConfig;
  tenantSlug: string;
  provider: MarketplaceWebConfig['providers'][number];
  /** The first row draws no rule above it. */
  first: boolean;
  connection: MarketplaceConnectionView | undefined;
  configured: boolean;
  /** Whether its Conectar is the screen's one solid step. */
  solid: boolean;
  onConnect: () => void;
  onCopied: () => void;
  onDisconnect: () => void;
}): JSX.Element {
  const words = config.useCopy();
  const row: RowContext = {
    copy: words.connections,
    provider: provider.id,
    name: provider.name,
    connection,
    testId: `marketplace-connection-${provider.id}`,
    onConnect,
  };
  return (
    <Box
      data-connected={isLive(connection) ? 'true' : 'false'}
      dataTestId={row.testId}
      direction="row"
      gap={1.5}
      align="center"
      py={1.5}
      {...(first ? {} : { bordered: 'top' as const })}
    >
      <ProviderMark name={provider.name} />
      <Box direction="column" gap={0.25} flex={1} minWidth={0}>
        <Box direction="row" gap={1} align="center" wrap>
          <Text variant="body" weight="semibold" as="span">
            {provider.name}
          </Text>
          <StateChip row={row} configured={configured} />
        </Box>
        {credentialsRefused(connection) ? <RefusedSentence row={row} /> : null}
        {awaitsMerchant(connection) ? (
          <AwaitsMerchant row={row} />
        ) : (
          <ConnectionMeta
            row={row}
            live={isLive(connection) ? connection : undefined}
            lastEvent={(iso) => words.when(seenDay(iso, words.dateLocale))}
            webhookUrl={() => config.api.webhookUrl(tenantSlug, provider.id)}
            onCopied={onCopied}
          />
        )}
      </Box>
      <RowActions row={row} configured={configured} solid={solid} onDisconnect={onDisconnect} />
    </Box>
  );
}

/** A store linked through the software's app with no store chosen yet, and Escolher a loja. */
function AwaitsMerchant({ row }: { row: RowContext }): JSX.Element {
  return (
    // The action sits under its sentence, so the sentence keeps the row's width at 320.
    <Box direction="column" gap={1} align="start">
      <Text variant="caption" as="span" dataTestId={`${row.testId}-awaits-merchant`}>
        {row.copy.awaitsMerchant(row.name)}
      </Text>
      <Button variant="solid" color="primary" size="sm" onClick={row.onConnect} dataTestId={`${row.testId}-choose-merchant`}>
        {row.copy.chooseMerchant}
      </Button>
    </Box>
  );
}

/** What every part of one row reads. */
interface RowContext {
  copy: MarketplaceConnectionsCopy;
  provider: string;
  name: string;
  connection: MarketplaceConnectionView | undefined;
  testId: string;
  onConnect: () => void;
}

/** "✓ Conectado" on a live connection the marketplace accepts; "Em breve" on one this host cannot connect yet. */
function StateChip({ row, configured }: { row: RowContext; configured: boolean }): JSX.Element | null {
  const live = isLive(row.connection);
  if (live && !credentialsRefused(row.connection)) {
    return <Chip label={`✓ ${row.copy.connected}`} size="sm" color="primary" variant="outlined" dataTestId={`${row.testId}-state`} />;
  }
  if (!live && !configured) {
    return <Chip label={row.copy.soon} size="sm" color="neutral" variant="outlined" dataTestId={`${row.testId}-soon`} />;
  }
  return null;
}

/** Why a refused connection brings no order, and where the store fixes it: the ⋮'s Editar conexão, or Reconectar. */
function RefusedSentence({ row }: { row: RowContext }): JSX.Element {
  const action = row.connection?.authMode === 'LINKED' ? row.copy.reconnect : row.copy.edit;
  return (
    <Text variant="caption" fade={false} color="danger" as="span" dataTestId={`${row.testId}-refused`}>
      {row.copy.credentialsRefused(row.name, action)}
    </Text>
  );
}

/**
 * A row's actions: ⋮ on a live connection; Conectar on none (off while the
 * marketplace is not configured here, never a form that would be refused); and
 * on a connection linked through the software's app whose store is not chosen
 * yet, the same ⋮ — its action that finishes it, "Escolher a loja", is drawn
 * under the row's sentence.
 */
function RowActions({
  row,
  configured,
  solid,
  onDisconnect,
}: {
  row: RowContext;
  configured: boolean;
  solid: boolean;
  onDisconnect: () => void;
}): JSX.Element {
  if (isLive(row.connection) || awaitsMerchant(row.connection)) {
    const items: DropdownMenuItem[] = [
      openItem(row),
      { id: 'disconnect', label: row.copy.disconnect, onClick: onDisconnect, dataTestId: `${row.testId}-disconnect` },
    ];
    return (
      // Its own flex line at the row's top, so a two-line row keeps the ⋮ beside its name.
      <Box alignSelf="start" direction="row">
        <CardKebab items={items} menuLabel={row.copy.menuOf(row.name)} dataTestId={`${row.testId}-menu`} tapSize={40} />
      </Box>
    );
  }
  return (
    <Button variant={solid ? 'solid' : 'outline'} color="primary" size="sm" disabled={!configured} onClick={row.onConnect} dataTestId={`${row.testId}-connect`}>
      {row.copy.connect}
    </Button>
  );
}

/** The ⋮'s first entry: Editar conexão, or Reconectar for a connection linked through the software's app. */
function openItem(row: RowContext): DropdownMenuItem {
  return row.connection?.authMode === 'LINKED'
    ? { id: 'reconnect', label: row.copy.reconnect, onClick: row.onConnect, dataTestId: `${row.testId}-reconnect` }
    : { id: 'edit', label: row.copy.edit, onClick: row.onConnect, dataTestId: `${row.testId}-edit` };
}

/** "Loja 9f3c2a71 · última atualização recebida hoje, 12:41 · Copiar endereço de integração", or "Não conectado". */
function ConnectionMeta({
  row,
  live,
  lastEvent,
  webhookUrl,
  onCopied,
}: {
  row: RowContext;
  /** The live connection, or undefined when there is none. */
  live: MarketplaceConnectionView | undefined;
  lastEvent: (iso: string) => string;
  webhookUrl: () => string;
  onCopied: () => void;
}): JSX.Element {
  const { copy } = row;
  if (live === undefined) {
    return (
      <Text variant="caption" fade={false} color="secondary" as="span">
        {copy.notConnected}
      </Text>
    );
  }
  const meta = copy.meta(live.externalMerchantId, live.lastEventAt === null ? null : lastEvent(live.lastEventAt));
  // A linked store has no address of its own to paste anywhere: the app's one webhook serves it.
  if (live.authMode === 'LINKED') {
    return (
      <Text variant="caption" fade={false} color="secondary" as="span">
        {meta}
      </Text>
    );
  }
  return (
    <Text variant="caption" fade={false} color="secondary" as="span">
      {meta}
      {/* On a phone or a touch screen the action takes a line of its own, 40 px tall, and the
          separator leaves; elsewhere the action follows the meta inline as a line of text. */}
      {meta === '' ? null : (
        <Box component="span" below={{ phoneOrTouch: true, hidden: true }}>
          {' · '}
        </Box>
      )}
      <Button
        variant="text"
        size="sm"
        inline
        underline
        onClick={() => void navigator.clipboard?.writeText(webhookUrl()).then(onCopied)}
        dataTestId={`${row.testId}-copy`}
      >
        {copy.copyWebhook}
      </Button>
    </Text>
  );
}
