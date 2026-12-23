import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Select from '@mui/material/Select';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import type { CorrelationRef, IntegrationAttempt } from '@12-apps/integration-log';
import { useState, type JSX } from 'react';

import type { IntegrationDiagnosticsClient } from './client';
import { correlationRefs } from './format';
import type { IntegrationDiagnosticsMessages } from './messages';
import { Breakable } from './breakable';
import { OutcomeChip, isRefusedInbound } from './outcome-chip';
import { BUTTON_FOCUS_RING, SELECT_FIELD_SX } from './segmented';
import { StateMessage } from './state-message';
import { tintOf } from './tint-of';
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
  return (
    <Box
      component="li"
      data-testid="integration-timeline-row"
      data-outcome={item.outcome}
      aria-current={current ? 'true' : undefined}
      sx={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: 1.25,
        alignItems: 'flex-start',
        py: 1,
        px: refused ? 1 : 0,
        borderBottom: '1px dashed',
        borderBottomColor: 'divider',
        borderLeft: refused ? 4 : 0,
        borderLeftColor: 'warning.main',
        bgcolor: (theme) => (refused ? alpha(tintOf(theme.palette.warning), 0.12) : 'transparent'),
        fontWeight: current ? 700 : 400,
      }}
    >
      <Typography component="span" color="text.secondary" sx={{ width: 64, flex: 'none', fontVariantNumeric: 'tabular-nums' }}>
        {messages.time(item.startedAt)}
      </Typography>
      <Box sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
        <Typography component="span" fontWeight={700}>
          <Breakable text={integrationName(item.integration)} />
        </Typography>{' '}
        · <Breakable text={item.operation} />{' '}
        <Typography component="span" variant="body2" color="text.secondary">
          {[messages.durationMs(item.durationMs), item.attempt > 1 ? messages.attemptNumber(item.attempt) : null]
            .filter(Boolean)
            .join(' · ')}
        </Typography>
      </Box>
      <OutcomeChip outcome={item.outcome} messages={messages} />
      {refusedInbound ? (
        // The row's full width, under the time, the call and the chip: never one word per line.
        <Typography
          variant="body2"
          color="text.primary"
          fontWeight={700}
          sx={{ flexBasis: '100%' }}
          data-testid="integration-timeline-refused-note"
        >
          {messages.refusedInbound}
        </Typography>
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
    <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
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
    <Select
      native
      size="small"
      value={String(props.picked)}
      onChange={(event) => props.onPick(Number(event.target.value))}
      inputProps={{ 'aria-label': props.label, 'data-testid': 'integration-timeline-ref' }}
      sx={{ ...SELECT_FIELD_SX, mb: 1, maxWidth: '100%' }}
    >
      {props.refs.map((option, index) => (
        <option key={`${option.kind}:${option.value}`} value={String(index)}>
          {props.correlationLabel(option)}
        </option>
      ))}
    </Select>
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
    <Box data-testid="integration-timeline">
      <RefPicker
        refs={refs}
        picked={picked}
        onPick={setPicked}
        label={messages.correlationLabel}
        correlationLabel={props.correlationLabel}
      />
      <TimelineRows state={state} props={props} />
      {state.moreFailed ? (
        <Typography role="alert" color="error" sx={{ mt: 1.5 }} data-testid="integration-timeline-more-error">
          {messages.timelineLoadFailed}
        </Typography>
      ) : null}
      {state.canLoadMore || state.loadingMore ? (
        <Button
          variant="outlined"
          disabled={state.loadingMore}
          onClick={state.loadMore}
          sx={{ mt: 1.5, minHeight: 40, textTransform: 'none', ...BUTTON_FOCUS_RING }}
          data-testid="integration-timeline-load-more"
        >
          {state.loadingMore ? messages.loading : state.moreFailed ? messages.retry : messages.loadMore}
        </Button>
      ) : null}
    </Box>
  );
}
