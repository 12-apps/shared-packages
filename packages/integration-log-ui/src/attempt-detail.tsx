import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Paper from '@mui/material/Paper';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import type { CorrelationRef, IntegrationAttempt } from '@12-apps/integration-log';
import { useLayoutEffect, useRef, type JSX, type KeyboardEvent, type ReactNode } from 'react';

import type { IntegrationDiagnosticsClient } from './client';
import { ExchangePair } from './exchange-pair';
import { correlationRefs } from './format';
import type { IntegrationDiagnosticsMessages } from './messages';
import { OutcomeChip, isRefusedInbound } from './outcome-chip';
import { BUTTON_FOCUS_RING, SEGMENT_SX } from './segmented';
import { StateMessage } from './state-message';
import { TimelineView } from './timeline-view';
import { AttemptList } from './attempt-list';
import type { GroupAttemptsState } from './use-diagnostics-data';

export type DetailTab = 'exchange' | 'timeline';

interface AttemptDetailProps {
  client: IntegrationDiagnosticsClient;
  /** The open group's attempts, newest first. */
  state: GroupAttemptsState;
  /** The group's count, for the list's heading. */
  total: number;
  /** The attempt drawn under the list: one of `state.attempts`. */
  attempt: IntegrationAttempt | null;
  onSelectAttempt: (attempt: IntegrationAttempt) => void;
  /** An attempt's error code as the host reads it (a provider's code and subcode). */
  errorCode: (attempt: IntegrationAttempt) => string | null;
  messages: IntegrationDiagnosticsMessages;
  tab: DetailTab;
  onTab: (tab: DetailTab) => void;
  integrationName: (integration: string) => string;
  correlationLabel: (ref: CorrelationRef) => string;
  tenantName: (tenantId: string) => string | undefined;
  /** Present when the detail is drawn OVER the list (a phone): the way back. */
  onBack?: () => void;
  /** Beside the list: the pane stays in view, this many px from the top, while the list scrolls under it. */
  stickyTop?: number;
}

/** Pinned under the screen's header, with its own scroll so its foot stays reachable. */
function stickyPane(top: number) {
  return { position: 'sticky', top, maxHeight: `calc(100vh - ${top + 8}px)`, overflowY: 'auto' } as const;
}

/** Long ids, names and messages break anywhere rather than push the page sideways. */
const WRAP = { overflowWrap: 'anywhere', minWidth: 0 } as const;

const TABS: readonly DetailTab[] = ['exchange', 'timeline'];

/** The tab pattern's arrow keys: Left and Right move between the two tabs and focus the new one. */
function onTabKey(event: KeyboardEvent<HTMLElement>, tab: DetailTab, onTab: (tab: DetailTab) => void): void {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();
  const next = TABS[(TABS.indexOf(tab) + 1) % TABS.length] ?? tab;
  onTab(next);
  const list = event.currentTarget;
  requestAnimationFrame(() => list.querySelector<HTMLElement>(`[data-tab="${next}"]`)?.focus());
}

function DetailTabs({ props, panelId }: { props: AttemptDetailProps; panelId: string }): JSX.Element {
  const { messages, tab } = props;
  const labels: Record<DetailTab, string> = { exchange: messages.tabExchange, timeline: messages.tabTimeline };
  return (
    <ToggleButtonGroup
      exclusive
      size="small"
      color="primary"
      value={tab}
      role="tablist"
      aria-label={messages.tabsLabel}
      onKeyDown={(event) => onTabKey(event, tab, props.onTab)}
      onChange={(_event, value: DetailTab | null) => {
        if (value) props.onTab(value);
      }}
      sx={{
        mb: 1.5,
        maxWidth: '100%',
        '& .MuiToggleButton-root': { ...SEGMENT_SX, flex: '0 1 auto', px: 1, fontSize: '0.8125rem' },
      }}
    >
      {TABS.map((value) => (
        <ToggleButton
          key={value}
          value={value}
          role="tab"
          aria-pressed={undefined}
          aria-selected={tab === value}
          aria-controls={panelId}
          tabIndex={tab === value ? 0 : -1}
          data-tab={value}
          data-testid={`integration-tab-${value}`}
        >
          {labels[value]}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}

function metaLine(attempt: IntegrationAttempt, props: AttemptDetailProps): string {
  const { messages } = props;
  const parts = [
    messages.time(attempt.startedAt),
    messages.durationMs(attempt.durationMs),
    attempt.attempt > 1 ? messages.attemptNumber(attempt.attempt) : null,
    ...correlationRefs(attempt).map(props.correlationLabel),
    attempt.tenantId ? (props.tenantName(attempt.tenantId) ?? attempt.tenantId) : null,
  ];
  return parts.filter(Boolean).join(' · ');
}

/** Small scalar facts (an inbound verdict, a provider code): metadata only, never message text. */
function factsLine(attempt: IntegrationAttempt): string | null {
  const entries = Object.entries(attempt.meta ?? {});
  return entries.length > 0 ? entries.map(([key, value]) => `${key}: ${String(value)}`).join(' · ') : null;
}

function AttemptBody({ attempt, props }: { attempt: IntegrationAttempt; props: AttemptDetailProps }): JSX.Element {
  const { messages } = props;
  const status = attempt.response?.status;
  const title = [
    props.integrationName(attempt.integration),
    attempt.operation,
    status === undefined ? null : messages.httpStatus(status),
  ]
    .filter(Boolean)
    .join(' · ');
  const facts = factsLine(attempt);
  const panelId = `integration-detail-panel-${attempt.id}`;
  return (
    <Box data-testid="integration-attempt" data-outcome={attempt.outcome} sx={{ minWidth: 0 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Typography component="h2" fontWeight={700} sx={{ flex: 1, fontSize: 'inherit', ...WRAP }}>
          {title}
        </Typography>
        <OutcomeChip outcome={attempt.outcome} messages={messages} testId="integration-attempt-outcome" />
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: facts ? 0 : 1.5, ...WRAP }}>
        {metaLine(attempt, props)}
      </Typography>
      {facts ? (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5, ...WRAP }} data-testid="integration-attempt-meta">
          {facts}
        </Typography>
      ) : null}
      {isRefusedInbound(attempt.outcome, attempt.direction) ? (
        <Alert
          severity="warning"
          variant="filled"
          // Dark ink on amber: white on it is 3.1:1, under WCAG AA.
          sx={{ mb: 1.5, color: 'common.black', '& .MuiAlert-icon': { color: 'common.black' } }}
          data-testid="integration-attempt-refused"
        >
          {messages.refusedInbound}
        </Alert>
      ) : null}
      <DetailTabs props={props} panelId={panelId} />
      <Box id={panelId} role="tabpanel" aria-label={props.tab === 'exchange' ? messages.tabExchange : messages.tabTimeline}>
        {props.tab === 'exchange' ? (
          <ExchangePair attempt={attempt} messages={messages} />
        ) : (
          <TimelineView
            key={attempt.id}
            client={props.client}
            attempt={attempt}
            messages={messages}
            integrationName={props.integrationName}
            correlationLabel={props.correlationLabel}
          />
        )}
      </Box>
    </Box>
  );
}

function content(props: AttemptDetailProps): ReactNode {
  const { state, messages } = props;
  if (state.status === 'loading') {
    return <StateMessage kind="loading" text={messages.loading} testId="integration-attempt-loading" />;
  }
  if (state.status === 'error') {
    return (
      <StateMessage
        kind="error"
        text={messages.attemptLoadFailed}
        actions={[{ label: messages.retry, onClick: state.retry }]}
        testId="integration-attempt-error"
      />
    );
  }
  if (!props.attempt) {
    // Rows were left unread: the group is not gone, it is past what the screen scans.
    const text = state.truncated ? messages.groupAttemptsUnread : messages.attemptMissing;
    return <StateMessage kind="info" text={text} testId="integration-attempt-missing" />;
  }
  return (
    <>
      <AttemptList
        attempts={state.attempts}
        truncated={state.truncated}
        total={props.total}
        selectedId={props.attempt.id}
        onSelect={props.onSelectAttempt}
        messages={messages}
        tenantName={props.tenantName}
        errorCode={props.errorCode}
      />
      <AttemptBody attempt={props.attempt} props={props} />
    </>
  );
}

/** The chosen group: every attempt it holds, then the chosen one's header and its exchange or timeline. */
export function AttemptDetail(props: AttemptDetailProps): JSX.Element {
  // While the next group loads, the pane keeps the height it had: the list beside it does not jump.
  const pane = useRef<HTMLDivElement>(null);
  const lastHeight = useRef(0);
  const loading = props.state.status === 'loading';
  useLayoutEffect(() => {
    if (!loading && pane.current) lastHeight.current = pane.current.getBoundingClientRect().height;
  });
  return (
    <Paper
      ref={pane}
      variant="outlined"
      aria-busy={loading}
      sx={{
        p: { xs: 1.25, sm: 1.75 },
        minWidth: 0,
        minHeight: loading && lastHeight.current > 0 ? `${lastHeight.current}px` : undefined,
        // Beside the list: pinned to the top of the viewport with its own scroll, so a row
        // far down the list opens a detail the person can see.
        ...(props.stickyTop === undefined ? {} : stickyPane(props.stickyTop)),
      }}
      data-testid="integration-detail"
    >
      {props.onBack ? (
        <Button
          // Drawn over the list: focus lands on the way back, which also scrolls the detail into view.
          autoFocus
          variant="outlined"
          onClick={props.onBack}
          sx={{ mb: 1.25, minHeight: 40, textTransform: 'none', ...BUTTON_FOCUS_RING }}
          data-testid="integration-detail-back"
        >
          {props.messages.back}
        </Button>
      ) : null}
      {content(props)}
    </Paper>
  );
}
