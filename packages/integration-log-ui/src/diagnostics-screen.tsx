/**
 * The diagnostics screen (FUT-571, prototype option A): a failures list with
 * the chosen group's attempts BESIDE it on a wide screen (every one listed,
 * the newest open and any other a tap away, FUT-6360), and the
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
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type JSX, type RefObject } from 'react';

import { AttemptDetail, type DetailTab } from './attempt-detail';
import type { IntegrationDiagnosticsClient, TenantOption } from './client';
import { FailureList } from './failure-list';
import { groupKey, supportText, type WindowHours } from './format';
import type { IntegrationDiagnosticsMessages } from './messages';
import { readScroll, scrollParentOf, writeScroll, type ScrollTarget } from './scroll-parent';
import { FilterBar, HeaderBar, type CopyState } from './toolbar';
import { useFailureGroups, useGroupAttempts, useTenants, type GroupAttemptsState } from './use-diagnostics-data';

export interface IntegrationDiagnosticsScreenProps {
  /** The host's reader over its own API and scope; hold ONE per scope (it keys every read). */
  client: IntegrationDiagnosticsClient;
  messages: IntegrationDiagnosticsMessages;
  /** The window the screen opens on. Defaults to 1 h, as the prototype. */
  initialHours?: WindowHours;
  /** How an integration id reads (`pagbank` → `PagBank`): host vocabulary. Defaults to the id. */
  integrationName?: (integration: string) => string;
  /**
   * An attempt's error code as the list of a group's attempts shows it: host vocabulary (a provider
   * that records a subcode beside its code). Defaults to the record's `error.code`.
   */
  errorCode?: (attempt: IntegrationAttempt) => string | null;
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
  /**
   * Where the pinned header sits, in px from the top of the scrolling element. Defaults to 0.
   * A host whose scrolling container has top padding passes minus that padding (`-16`), so no
   * row shows above the header while the list scrolls.
   */
  stickyTop?: number;
}

const defaultNow = (): Date => new Date();
const NO_GROUPS: readonly FailureGroup[] = [];
const identity = (value: string): string => value;
const defaultCorrelationLabel = (ref: CorrelationRef): string => `${ref.kind} ${ref.value}`;
const defaultErrorCode = (attempt: IntegrationAttempt): string | null => attempt.error?.code ?? null;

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
    errorCode: props.errorCode ?? defaultErrorCode,
    copyText: props.copyText ?? clipboardWrite,
    initialHours: props.initialHours ?? 1,
    stickyTop: props.stickyTop ?? 0,
  };
}

/**
 * Which group is open. Wide: the first group sits beside the list until
 * another is clicked. Narrow: nothing is open until tapped, and the detail
 * closes back onto the list, at the exact scroll it was opened from: the scroll
 * of the screen's nearest scrolling ancestor, which is the window only when no
 * host container scrolls.
 * Only a READY list selects: while a new window loads, or after it failed,
 * no detail of the old window stays on screen.
 */
function useSelection(groups: readonly FailureGroup[], stacked: boolean, rootRef: RefObject<HTMLElement | null>) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [returnKey, setReturnKey] = useState<string | null>(null);
  const [tab, setTab] = useState<DetailTab>('exchange');
  // Bumped by every open and every new question: an attempt picked in one opening never carries over.
  const [opening, setOpening] = useState(0);
  const scrollAtOpen = useRef<{ target: ScrollTarget; top: number } | null>(null);
  const selected = useMemo(() => {
    const match = groups.find((group) => groupKey(group) === selectedKey);
    if (match) return match;
    return stacked ? null : (groups[0] ?? null);
  }, [groups, selectedKey, stacked]);
  const back = useCallback((): void => {
    setReturnKey(selectedKey);
    setDetailOpen(false);
  }, [selectedKey]);
  const showDetail = selected !== null && (!stacked || detailOpen);
  // Back on the list: the scroll the row was opened from, exactly (the row takes focus without scrolling).
  useLayoutEffect(() => {
    if (showDetail || scrollAtOpen.current === null) return;
    writeScroll(scrollAtOpen.current.target, scrollAtOpen.current.top);
    scrollAtOpen.current = null;
  }, [showDetail]);
  return {
    selected,
    tab,
    setTab,
    showDetail,
    select: (group: FailureGroup): void => {
      if (stacked) {
        const target = scrollParentOf(rootRef.current);
        scrollAtOpen.current = { target, top: readScroll(target) };
      }
      setSelectedKey(groupKey(group));
      setTab('exchange');
      setDetailOpen(true);
      setOpening((n) => n + 1);
    },
    /** A new window or filter: the old window's choice does not carry over. */
    reset: (): void => {
      setOpening((n) => n + 1);
      setSelectedKey(null);
      setDetailOpen(false);
      setReturnKey(null);
      scrollAtOpen.current = null;
    },
    opening,
    focusKey: stacked ? returnKey : null,
    back,
  };
}

/**
 * Which of the open group's attempts is drawn: the one picked, else the newest.
 * A pick belongs to ONE opening of its group: reopening it, another group, a new
 * window or filter all start again on the newest.
 */
function useAttemptChoice(group: FailureGroup | null, opening: number, attempts: GroupAttemptsState) {
  const key = group ? JSON.stringify([groupKey(group), opening]) : null;
  const [picked, setPicked] = useState<{ key: string | null; id: string | null }>({ key: null, id: null });
  const id = picked.key === key ? picked.id : null;
  const attempt =
    attempts.status === 'ready' ? (attempts.attempts.find((item) => item.id === id) ?? attempts.attempts[0] ?? null) : null;
  return { attempt, pick: (next: IntegrationAttempt): void => setPicked({ key, id: next.id }) };
}

/** Escape closes the detail drawn over the list, as its back button does. */
function useEscapeBack(back: (() => void) | undefined): void {
  useEffect(() => {
    if (!back) return undefined;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !event.defaultPrevented) back();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [back]);
}

/** "Copy for support": one tap, and its outcome shown until another attempt is on screen. */
function useCopyForSupport(attempt: IntegrationAttempt | null, copyText: (text: string) => Promise<void>) {
  const [copy, setCopy] = useState<{ id: string | null; state: CopyState }>({ id: null, state: 'idle' });
  const onCopy = (): void => {
    if (!attempt) return;
    const id = attempt.id;
    // A host writer that throws instead of rejecting still reads as "could not copy".
    Promise.resolve()
      .then(() => copyText(supportText(attempt)))
      .then(
        () => setCopy({ id, state: 'copied' }),
        () => setCopy({ id, state: 'failed' }),
      );
  };
  const copyState: CopyState = attempt && copy.id === attempt.id ? copy.state : 'idle';
  return { copyState, onCopy };
}

/** The window and the two filters; changing any of them clears the open group. */
function useQuestion(initialHours: WindowHours, onChange: () => void) {
  const [hours, setHours] = useState<WindowHours>(initialHours);
  const [tenantId, setTenantId] = useState<string | undefined>(undefined);
  const [integration, setIntegration] = useState<string | undefined>(undefined);
  return {
    hours,
    tenantId,
    integration,
    setHours: (next: WindowHours): void => {
      onChange();
      setHours(next);
    },
    setTenantId: (next: string | undefined): void => {
      onChange();
      setTenantId(next);
    },
    setIntegration: (next: string | undefined): void => {
      onChange();
      setIntegration(next);
    },
  };
}

/** The header's drawn height, so the detail pinned beside the list sits just under it. */
function useHeight(): [number, (node: HTMLDivElement | null) => void] {
  const [height, setHeight] = useState(0);
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    if (!node) return undefined;
    const measure = (): void => setHeight(node.offsetHeight);
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [node]);
  return [height, setNode];
}

/** List beside detail: 320px for the list up to 1200px wide, so the pair sits side by side at 1024. */
const SPLIT_COLUMNS = { md: '320px minmax(0, 1fr)', lg: '380px minmax(0, 1fr)' } as const;

/** Everything the screen reads and holds, wired together: the body below only draws it. */
function useDiagnostics(props: IntegrationDiagnosticsScreenProps, defaults: ReturnType<typeof withDefaults>) {
  const { client } = props;
  const rootRef = useRef<HTMLDivElement | null>(null);
  const stacked = useStackedLayout(props.layout);
  const resetRef = useRef<() => void>(() => undefined);
  const question = useQuestion(defaults.initialHours, () => resetRef.current());
  const { hours, tenantId, integration } = question;
  const tenants = useTenants(client);
  const groupsState = useFailureGroups({ client, hours, tenantId, integration, now: defaults.now });
  const integrations = useSeenIntegrations(groupsState.groups, props.integrations);
  const selection = useSelection(groupsState.status === 'ready' ? groupsState.groups : NO_GROUPS, stacked, rootRef);
  resetRef.current = selection.reset;
  const attempts = useGroupAttempts(client, selection.selected, groupsState.window, tenantId);
  const choice = useAttemptChoice(selection.selected, selection.opening, attempts);
  const attempt = selection.selected ? choice.attempt : null;
  const copy = useCopyForSupport(attempt, defaults.copyText);
  const overList = stacked && selection.showDetail;
  useEscapeBack(overList ? selection.back : undefined);
  return {
    rootRef,
    stacked,
    question,
    tenants,
    groupsState,
    integrations,
    selection,
    attempts,
    attempt,
    pickAttempt: choice.pick,
    copy,
    overList,
    // Loading, empty and error take the whole width: no blank pane beside them.
    twoColumns: !stacked && selection.showDetail,
    selectedKey: selection.selected ? groupKey(selection.selected) : null,
  };
}

export function IntegrationDiagnosticsScreen(props: IntegrationDiagnosticsScreenProps): JSX.Element {
  const { client, messages } = props;
  const defaults = withDefaults(props);
  const { now, integrationName, correlationLabel, stickyTop } = defaults;
  const [headerHeight, headerRef] = useHeight();
  const view = useDiagnostics(props, defaults);
  const { stacked, question, tenants, selection, twoColumns } = view;
  const { hours, tenantId } = question;

  return (
    <Box ref={view.rootRef} sx={{ bgcolor: 'background.default', minHeight: '100%' }} data-testid="integration-diagnostics">
      <HeaderBar
        ref={headerRef}
        messages={messages}
        canCopy={view.attempt !== null}
        copyState={view.copy.copyState}
        onCopy={view.copy.onCopy}
        stickyTop={stickyTop}
      />
      <FilterBar
        messages={messages}
        hours={hours}
        onHours={question.setHours}
        tenants={tenants}
        tenantId={tenantId}
        onTenant={question.setTenantId}
        integrations={view.integrations}
        integration={question.integration}
        onIntegration={question.setIntegration}
        integrationName={integrationName}
      />
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: twoColumns ? SPLIT_COLUMNS : 'minmax(0, 1fr)',
          alignItems: 'start',
          gap: 1.5,
          px: { xs: 1.5, sm: 2 },
          pb: 2,
        }}
      >
        {view.overList ? null : (
          <FailureList
            state={view.groupsState}
            messages={messages}
            hours={hours}
            onHours={question.setHours}
            selectedKey={view.selectedKey}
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
            state={view.attempts}
            total={selection.selected?.count ?? 0}
            attempt={view.attempt}
            onSelectAttempt={view.pickAttempt}
            errorCode={defaults.errorCode}
            messages={messages}
            tab={selection.tab}
            onTab={selection.setTab}
            integrationName={integrationName}
            correlationLabel={correlationLabel}
            tenantName={(id) => nameOf(tenants, id)}
            onBack={stacked ? selection.back : undefined}
            stickyTop={twoColumns ? stickyTop + headerHeight + 8 : undefined}
          />
        ) : null}
      </Box>
    </Box>
  );
}
