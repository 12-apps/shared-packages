import { Alert } from '@12-apps/ui/data-display/Alert';
import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import { useCompact } from '@12-apps/ui/layout/useCompact';
import { Text } from '@12-apps/ui/typography/Text';
import type { CorrelationRef, IntegrationAttempt } from '@12-apps/integration-log';
import { useLayoutEffect, useRef, type ComponentRef, type JSX, type ReactNode } from 'react';

import type { IntegrationDiagnosticsClient } from './client';
import { ExchangePair } from './exchange-pair';
import { correlationRefs } from './format';
import type { IntegrationDiagnosticsMessages } from './messages';
import { OutcomeChip, isRefusedInbound } from './outcome-chip';
import { TITLE_BASIS, focusInView, heightOf } from './platform';
import { SegmentTabs } from './segments';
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
  return { position: 'sticky', top: `px(${top})`, maxHeight: { viewportMinus: top + 8 }, scroll: true } as const;
}

/** A line of facts under the title: long ids and names break anywhere rather than push the page sideways. */
function Facts({ text }: { text: string }): JSX.Element {
  return (
    <Text size="sm" lineHeight={1.43} color="secondary" align="start" wrapAnywhere>
      {text}
    </Text>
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
    <Box dataTestId="integration-attempt" data-outcome={attempt.outcome} minWidth={0}>
      <Box direction="row" wrap align="center" gap={1}>
        <Box component="h2" m={0} grow={1} basis={TITLE_BASIS} minWidth={0}>
          <Text weight="bold" align="start" wrapAnywhere>
            {title}
          </Text>
        </Box>
        <OutcomeChip outcome={attempt.outcome} messages={messages} testId="integration-attempt-outcome" />
      </Box>
      <Box mt={0.5} mb={facts ? 0 : 1.5}>
        <Facts text={metaLine(attempt, props)} />
      </Box>
      {facts ? (
        <Box mb={1.5} dataTestId="integration-attempt-meta">
          <Facts text={facts} />
        </Box>
      ) : null}
      {isRefusedInbound(attempt.outcome, attempt.direction) ? (
        <Box mb={1.5}>
          <Alert variant="warning" tabIndex={-1} dataTestId="integration-attempt-refused">
            {messages.refusedInbound}
          </Alert>
        </Box>
      ) : null}
      <Box mb={1.5}>
        <SegmentTabs
          label={messages.tabsLabel}
          segments={[
            { value: 'exchange', label: messages.tabExchange, testId: 'integration-tab-exchange' },
            { value: 'timeline', label: messages.tabTimeline, testId: 'integration-tab-timeline' },
          ]}
          value={props.tab}
          onChange={props.onTab}
          panelId={panelId}
        />
      </Box>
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

/** The way back, drawn over the list: focus lands on it, which also scrolls the detail into view. */
function BackButton({ label, onBack }: { label: string; onBack: () => void }): JSX.Element {
  const button = useRef<ComponentRef<typeof Button>>(null);
  useLayoutEffect(() => focusInView(button.current), []);
  return (
    <Box direction="row" mb={1.25}>
      <Button ref={button} variant="outline" size="sm" minTapHeight={40} onClick={onBack} dataTestId="integration-detail-back">
        {label}
      </Button>
    </Box>
  );
}

/** The chosen group: every attempt it holds, then the chosen one's header and its exchange or timeline. */
export function AttemptDetail(props: AttemptDetailProps): JSX.Element {
  // While the next group loads, the pane keeps the height it had: the list beside it does not jump.
  const pane = useRef<ComponentRef<typeof Box>>(null);
  const lastHeight = useRef(0);
  const phone = useCompact(600);
  const loading = props.state.status === 'loading';
  useLayoutEffect(() => {
    if (!loading) lastHeight.current = heightOf(pane.current);
  });
  return (
    <Box
      ref={pane}
      bg="paper"
      bordered
      radius="1x"
      aria-busy={loading}
      p={phone ? 1.25 : 1.75}
      minWidth={0}
      minHeight={loading && lastHeight.current > 0 ? `px(${lastHeight.current})` : undefined}
      // Beside the list: pinned to the top of the viewport with its own scroll, so a row
      // far down the list opens a detail the person can see.
      {...(props.stickyTop === undefined ? {} : stickyPane(props.stickyTop))}
      dataTestId="integration-detail"
    >
      {props.onBack ? <BackButton label={props.messages.back} onBack={props.onBack} /> : null}
      {content(props)}
    </Box>
  );
}
