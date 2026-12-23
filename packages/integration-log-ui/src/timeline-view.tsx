import { Button } from '@12-apps/ui/form/Button';
import { NativeSelect } from '@12-apps/ui/form/NativeSelect';
import { Box } from '@12-apps/ui/layout/Box';
import { Text } from '@12-apps/ui/typography/Text';
import type { CorrelationRef, IntegrationAttempt } from '@12-apps/integration-log';
import { useState, type JSX } from 'react';

import type { IntegrationDiagnosticsClient } from './client';
import { correlationRefs } from './format';
import type { IntegrationDiagnosticsMessages } from './messages';
import { Breakable } from './breakable';
import { OutcomeChip, isRefusedInbound } from './outcome-chip';
import { EdgeBar } from './selected-row';
import { StateMessage } from './state-message';
import { useTimeline, type TimelineState } from './use-diagnostics-data';

interface TimelineViewProps {
  client: IntegrationDiagnosticsClient;
  /** The attempt the timeline is opened from: its correlation ids are the choices. */
  attempt: IntegrationAttempt;
  messages: IntegrationDiagnosticsMessages;
  integrationName: (integration: string) => string;
  correlationLabel: (ref: CorrelationRef) => string;
}

interface RowProps {
  item: IntegrationAttempt;
  current: boolean;
  messages: IntegrationDiagnosticsMessages;
  integrationName: (integration: string) => string;
}

function TimelineRow({ item, current, messages, integrationName }: RowProps): JSX.Element {
  const refusedInbound = isRefusedInbound(item.outcome, item.direction);
  const refused = item.outcome === 'refused';
  const weight = current ? 'bold' : 'normal';
  const took = [messages.durationMs(item.durationMs), item.attempt > 1 ? messages.attemptNumber(item.attempt) : null]
    .filter(Boolean)
    .join(' · ');
  return (
    <Box
      component="li"
      dataTestId="integration-timeline-row"
      data-outcome={item.outcome}
      aria-current={current ? 'true' : undefined}
      position="relative"
      direction="row"
      wrap
      gap={1.25}
      align="start"
      py={1}
      pr={refused ? 1 : 0}
      // The text's 8px, after the 4px bar.
      pl={refused ? 1.5 : 0}
      bordered="bottom"
      borderStyle="dashed"
      tint={refused ? { color: 'warning', alpha: 0.12 } : undefined}
    >
      {refused ? <EdgeBar color="warning" width={4} /> : null}
      {/* A floor, not a width: the box follows the text when a reader makes it larger. */}
      <Box minWidth={64} shrink={0}>
        <Text color="secondary" align="start" noWrap tabularNums>
          {messages.time(item.startedAt)}
        </Text>
      </Box>
      {/* Its room beside the widest chip at 320px: when larger text leaves less, the chip goes to its own line. */}
      <Box flex={1} minWidth={55}>
        <Text weight={weight} align="start" wrapAnywhere>
          <Text weight="bold">
            <Breakable text={integrationName(item.integration)} />
          </Text>{' '}
          · <Breakable text={item.operation} />{' '}
          <Text size="sm" lineHeight={1.43} color="secondary">
            {took}
          </Text>
        </Text>
      </Box>
      <OutcomeChip outcome={item.outcome} messages={messages} />
      {refusedInbound ? (
        // The row's full width, under the time, the call and the chip: never one word per line.
        <Box basis="100%" dataTestId="integration-timeline-refused-note">
          <Text size="sm" lineHeight={1.43} weight="bold" align="start">
            {messages.refusedInbound}
          </Text>
        </Box>
      ) : null}
    </Box>
  );
}

/** The rows, or the loading, error or empty state in their place. */
function TimelineRows({ state, props }: { state: TimelineState; props: TimelineViewProps }): JSX.Element {
  const { messages } = props;
  if (state.status === 'loading') {
    return <StateMessage kind="loading" text={messages.loading} testId="integration-timeline-loading" />;
  }
  if (state.status === 'error') {
    return (
      <StateMessage
        kind="error"
        text={messages.timelineLoadFailed}
        actions={[{ label: messages.retry, onClick: state.retry }]}
        testId="integration-timeline-error"
      />
    );
  }
  if (state.attempts.length === 0) {
    return <StateMessage kind="empty" text={messages.timelineEmpty} testId="integration-timeline-empty" />;
  }
  return (
    <Box component="ul" m={0} p={0}>
      {state.attempts.map((item) => (
        <TimelineRow
          key={item.id}
          item={item}
          current={item.id === props.attempt.id}
          messages={messages}
          integrationName={props.integrationName}
        />
      ))}
    </Box>
  );
}

/** Which of the attempt's correlation ids the timeline follows; drawn only when there is a choice. */
function RefPicker(props: {
  refs: readonly CorrelationRef[];
  picked: number;
  onPick: (index: number) => void;
  label: string;
  correlationLabel: (ref: CorrelationRef) => string;
}): JSX.Element | null {
  if (props.refs.length < 2) return null;
  return (
    // The layer is React Native's: there an open list hangs in this box, over the rows after it.
    <Box mb={1} zIndex={1}>
      <NativeSelect
        aria-label={props.label}
        size="sm"
        fullWidth={false}
        options={props.refs.map((option, index) => ({ value: String(index), label: props.correlationLabel(option) }))}
        value={String(props.picked)}
        onChange={(value) => props.onPick(Number(value))}
        dataTestId="integration-timeline-ref"
      />
    </Box>
  );
}

/** Every attempt for one of the attempt's correlation ids, in order, paged by the reader's cursor. */
export function TimelineView(props: TimelineViewProps): JSX.Element {
  const { client, attempt, messages } = props;
  const refs = correlationRefs(attempt);
  const [picked, setPicked] = useState(0);
  const ref = refs[Math.min(picked, refs.length - 1)] ?? null;
  const state = useTimeline(client, ref, attempt.tenantId);

  if (!ref) return <StateMessage kind="info" text={messages.noCorrelation} testId="integration-timeline-none" />;
  return (
    <Box dataTestId="integration-timeline">
      <RefPicker
        refs={refs}
        picked={picked}
        onPick={setPicked}
        label={messages.correlationLabel}
        correlationLabel={props.correlationLabel}
      />
      <TimelineRows state={state} props={props} />
      {state.moreFailed ? (
        <Box role="alert" mt={1.5} dataTestId="integration-timeline-more-error">
          <Text color="danger" align="start">
            {messages.timelineLoadFailed}
          </Text>
        </Box>
      ) : null}
      {state.canLoadMore || state.loadingMore ? (
        <Box direction="row" mt={1.5}>
          <Button
            variant="outline"
            size="sm"
            minTapHeight={40}
            disabled={state.loadingMore}
            onClick={state.loadMore}
            dataTestId="integration-timeline-load-more"
          >
            {state.loadingMore ? messages.loading : state.moreFailed ? messages.retry : messages.loadMore}
          </Button>
        </Box>
      ) : null}
    </Box>
  );
}
