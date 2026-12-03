/**
 * The diagnostics screen (FUT-571, prototype option A): a failures list with
 * the latest attempt of the chosen group BESIDE it on a wide screen, and the
 * same detail drawn OVER the list on a narrow one, with a way back.
 *
 * Everything it reads comes through the host's {@link IntegrationDiagnosticsClient}
 * and every word through the required messages pack. It assumes no scope:
 * the store filter appears only when the client lists stores.
 */
import Box from '@mui/material/Box';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import type { CorrelationRef, IntegrationAttempt } from '@12-apps/integration-log';
import type { FailureGroup } from '@12-apps/integration-log/query';
import { useEffect, useMemo, useState, type JSX } from 'react';

import { AttemptDetail, type DetailTab } from './attempt-detail';
import type { IntegrationDiagnosticsClient, TenantOption } from './client';
import { FailureList } from './failure-list';
import { groupKey, supportText, type WindowHours } from './format';
import type { IntegrationDiagnosticsMessages } from './messages';
import { FilterBar, HeaderBar, type CopyState } from './toolbar';
import { useFailureGroups, useLatestAttempt, useTenants } from './use-diagnostics-data';

export interface IntegrationDiagnosticsScreenProps {
  /** The host's reader over its own API and scope; hold ONE per scope (it keys every read). */
  client: IntegrationDiagnosticsClient;
  messages: IntegrationDiagnosticsMessages;
  /** The window the screen opens on. Defaults to 1 h, as the prototype. */
  initialHours?: WindowHours;
  /** How an integration id reads (`pagbank` → `PagBank`): host vocabulary. Defaults to the id. */
  integrationName?: (integration: string) => string;
  /** How a correlation id reads (`order` → `pedido #1841`): host vocabulary. Defaults to `kind value`. */
  correlationLabel?: (ref: CorrelationRef) => string;
  /** The integrations the filter offers. Defaults to every integration the summaries have shown. */
  integrations?: readonly string[];
  /** `split` (list + detail beside it), `stacked` (detail over the list), or `auto` by width. */
  layout?: 'auto' | 'split' | 'stacked';
  /** Writes the support block. Defaults to the browser clipboard. */
  copyText?: (text: string) => Promise<void>;
  /** The clock: relative times and the window end. Defaults to `new Date()`. */
  now?: () => Date;
}

const defaultNow = (): Date => new Date();
const identity = (value: string): string => value;
const defaultCorrelationLabel = (ref: CorrelationRef): string => `${ref.kind} ${ref.value}`;

function clipboardWrite(text: string): Promise<void> {
  if (typeof navigator === 'undefined' || !navigator.clipboard) return Promise.reject(new Error('no clipboard'));
  return navigator.clipboard.writeText(text);
}

/** Integrations seen so far, so the filter keeps offering the others once one is picked. */
function useSeenIntegrations(groups: readonly FailureGroup[], fixed: readonly string[] | undefined): readonly string[] {
  const [seen, setSeen] = useState<readonly string[]>([]);
  useEffect(() => {
    setSeen((current) => {
      const next = new Set(current);
      for (const group of groups) next.add(group.integration);
      return next.size === current.length ? current : [...next].sort();
    });
  }, [groups]);
  return fixed ?? seen;
}

function useStackedLayout(layout: IntegrationDiagnosticsScreenProps['layout']): boolean {
  const theme = useTheme();
  const narrow = useMediaQuery(theme.breakpoints.down('md'), { noSsr: true });
  return layout === 'stacked' || (layout !== 'split' && narrow);
}

/** A store's name, or undefined when none is chosen or the client does not list it. */
function nameOf(tenants: readonly TenantOption[], id: string | undefined): string | undefined {
  return id === undefined ? undefined : tenants.find((tenant) => tenant.id === id)?.name;
}

/** The props with their defaults filled: the screen body reads no `??`. */
function withDefaults(props: IntegrationDiagnosticsScreenProps) {
  return {
    now: props.now ?? defaultNow,
    integrationName: props.integrationName ?? identity,
    correlationLabel: props.correlationLabel ?? defaultCorrelationLabel,
    copyText: props.copyText ?? clipboardWrite,
    initialHours: props.initialHours ?? 1,
  };
}

/**
 * Which group is open. Wide: the first group sits beside the list until
 * another is clicked. Narrow: nothing is open until tapped, and the detail
 * closes back onto the list.
 */
function useSelection(groups: readonly FailureGroup[], stacked: boolean) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [returnKey, setReturnKey] = useState<string | null>(null);
  const [tab, setTab] = useState<DetailTab>('exchange');
  const selected = useMemo(() => {
    const match = groups.find((group) => groupKey(group) === selectedKey);
    if (match) return match;
    return stacked ? null : (groups[0] ?? null);
  }, [groups, selectedKey, stacked]);
  return {
    selected,
    tab,
    setTab,
    showDetail: selected !== null && (!stacked || detailOpen),
    select: (group: FailureGroup): void => {
      setSelectedKey(groupKey(group));
      setTab('exchange');
      setDetailOpen(true);
    },
    // Back on the list, focus returns to the row that was opened (and scrolls it into view).
    focusKey: stacked ? returnKey : null,
    back: (): void => {
      setReturnKey(selectedKey);
      setDetailOpen(false);
    },
  };
}

/** "Copy for support": one tap, and its outcome shown until another attempt is on screen. */
function useCopyForSupport(
  attempt: IntegrationAttempt | null,
  copyText: (text: string) => Promise<void>,
  tenantName: (id: string) => string | undefined,
) {
  const [copy, setCopy] = useState<{ id: string | null; state: CopyState }>({ id: null, state: 'idle' });
  const onCopy = (): void => {
    if (!attempt) return;
    const id = attempt.id;
    const text = supportText(attempt, attempt.tenantId ? tenantName(attempt.tenantId) : undefined);
    copyText(text).then(
      () => setCopy({ id, state: 'copied' }),
      () => setCopy({ id, state: 'failed' }),
    );
  };
  const copyState: CopyState = attempt && copy.id === attempt.id ? copy.state : 'idle';
  return { copyState, onCopy };
}

export function IntegrationDiagnosticsScreen(props: IntegrationDiagnosticsScreenProps): JSX.Element {
  const { client, messages } = props;
  const { now, integrationName, correlationLabel, copyText, initialHours } = withDefaults(props);
  const stacked = useStackedLayout(props.layout);
  const [hours, setHours] = useState<WindowHours>(initialHours);
  const [tenantId, setTenantId] = useState<string | undefined>(undefined);
  const [integration, setIntegration] = useState<string | undefined>(undefined);

  const tenants = useTenants(client);
  const tenantName = (id: string): string | undefined => nameOf(tenants, id);
  const groupsState = useFailureGroups({ client, hours, tenantId, integration, now });
  const integrations = useSeenIntegrations(groupsState.groups, props.integrations);
  const selection = useSelection(groupsState.groups, stacked);
  const latest = useLatestAttempt(client, selection.selected, groupsState.window, tenantId);
  const attempt = selection.selected && latest.status === 'ready' ? latest.attempt : null;
  const { copyState, onCopy } = useCopyForSupport(attempt, copyText, tenantName);
  // Loading, empty and error take the whole width: no blank pane beside them.
  const twoColumns = !stacked && selection.showDetail;

  return (
    <Box sx={{ bgcolor: 'background.default', minHeight: '100%' }} data-testid="integration-diagnostics">
      <HeaderBar messages={messages} canCopy={attempt !== null} copyState={copyState} onCopy={onCopy} />
      <FilterBar
        messages={messages}
        hours={hours}
        onHours={setHours}
        tenants={tenants}
        tenantId={tenantId}
        onTenant={setTenantId}
        integrations={integrations}
        integration={integration}
        onIntegration={setIntegration}
        integrationName={integrationName}
      />
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: twoColumns ? '380px minmax(0, 1fr)' : '1fr',
          alignItems: 'start',
          gap: 1.5,
          px: 2,
          pb: 2,
        }}
      >
        {stacked && selection.showDetail ? null : (
          <FailureList
            state={groupsState}
            messages={messages}
            hours={hours}
            selectedKey={selection.selected ? groupKey(selection.selected) : null}
            onSelect={selection.select}
            focusKey={selection.focusKey}
            integrationName={integrationName}
            tenantName={nameOf(tenants, tenantId)}
            now={now()}
          />
        )}
        {selection.showDetail ? (
          <AttemptDetail
            client={client}
            state={latest}
            messages={messages}
            tab={selection.tab}
            onTab={selection.setTab}
            integrationName={integrationName}
            correlationLabel={correlationLabel}
            tenantName={tenantName}
            onBack={stacked ? selection.back : undefined}
          />
        ) : null}
      </Box>
    </Box>
  );
}
