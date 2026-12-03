import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Chip from '@mui/material/Chip';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import type { Theme } from '@mui/material/styles';
import type { FailureGroup } from '@12-apps/integration-log/query';
import { useEffect, useRef, type JSX } from 'react';

import { WINDOW_HOURS, groupKey, type WindowHours } from './format';
import type { IntegrationDiagnosticsMessages } from './messages';
import { Breakable } from './breakable';
import { OutcomeChip } from './outcome-chip';
import { BUTTON_FOCUS_RING, INSET_FOCUS_RING } from './segmented';
import { StateMessage } from './state-message';
import type { FailureGroupsState } from './use-diagnostics-data';

interface FailureListProps {
  state: FailureGroupsState;
  messages: IntegrationDiagnosticsMessages;
  hours: WindowHours;
  /** The empty state's next step: a wider window. */
  onHours: (hours: WindowHours) => void;
  selectedKey: string | null;
  onSelect: (group: FailureGroup) => void;
  integrationName: (integration: string) => string;
  /** The chosen store's name, shown on every row while the list is filtered to it. */
  tenantName: string | undefined;
  now: Date;
  /** The row focus returns to when the detail drawn over the list closes. */
  focusKey?: string | null;
}

interface GroupRowProps {
  group: FailureGroup;
  selected: boolean;
  onSelect: (group: FailureGroup) => void;
  messages: IntegrationDiagnosticsMessages;
  integrationName: (integration: string) => string;
  tenantName: string | undefined;
  now: Date;
  focus: boolean;
}

/**
 * One line of a row. It WRAPS, never cuts: a phone has no tooltip, so nothing
 * may hide behind one (draft ADR 0350). Ids break after a `.` before mid-word.
 */
function Line(props: { text: string; strong?: boolean; secondary?: boolean }): JSX.Element {
  return (
    <Typography
      component="span"
      display="block"
      variant={props.strong ? 'body1' : 'body2'}
      fontWeight={props.strong ? 700 : 400}
      color={props.secondary ? 'text.secondary' : 'text.primary'}
      sx={{ minWidth: 0, flex: 1, overflowWrap: 'anywhere' }}
    >
      <Breakable text={props.text} />
    </Typography>
  );
}

/** The count in solid failure red, white ink: 4.5:1 on any row, light or night. A refusal's count is neutral. */
function countSx(refused: boolean) {
  if (refused) return { flex: 'none' };
  return {
    flex: 'none',
    bgcolor: 'error.dark',
    color: (theme: Theme) => theme.palette.getContrastText(theme.palette.error.dark),
  };
}

function GroupRow(props: GroupRowProps): JSX.Element {
  const { group, selected, messages, integrationName, tenantName, now } = props;
  const row = useRef<HTMLButtonElement>(null);
  const refused = group.outcome === 'refused';
  const when = messages.ago(Math.max(0, now.getTime() - group.lastSeen.getTime()));
  useEffect(() => {
    // Back from the detail: focus without scrolling, the screen restores the exact scroll itself.
    if (props.focus) row.current?.focus({ preventScroll: true });
  }, [props.focus]);
  return (
    <Box component="li" sx={{ m: 0, p: 0 }}>
      <ButtonBase
        ref={row}
        onClick={() => props.onSelect(group)}
        aria-current={selected ? 'true' : undefined}
        data-testid="integration-failure-group"
        data-outcome={group.outcome}
        sx={{
          display: 'block',
          width: '100%',
          minWidth: 0,
          textAlign: 'left',
          px: 1.75,
          py: 1.5,
          borderBottom: 1,
          borderColor: 'divider',
          bgcolor: selected ? 'action.selected' : 'background.paper',
          boxShadow: (theme) => (selected ? `inset 3px 0 ${theme.palette.primary.main}` : 'none'),
          ...INSET_FOCUS_RING,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1, minWidth: 0 }}>
          <Line text={`${integrationName(group.integration)} · ${group.operation}`} strong />
          <Chip size="small" label={messages.failureCount(group.count)} sx={countSx(refused)} />
        </Box>
        {/* The refusal sits on the error's line, so the name line keeps its whole width. */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0, mt: refused ? 0.5 : 0 }}>
          {refused ? <OutcomeChip outcome="refused" messages={messages} testId="integration-failure-group-refused" /> : null}
          <Line text={messages.errorClass(group.errorClass)} />
        </Box>
        <Line text={[when, tenantName].filter(Boolean).join(' · ')} secondary />
      </ButtonBase>
    </Box>
  );
}

/** The windows wider than the chosen one: the empty state's next step. */
function widerWindows(hours: WindowHours): readonly WindowHours[] {
  return WINDOW_HOURS.filter((candidate) => candidate > hours);
}

function LoadMore({ state, messages }: { state: FailureGroupsState; messages: IntegrationDiagnosticsMessages }): JSX.Element | null {
  if (!state.canLoadMore && !state.loadingMore) return null;
  return (
    <Box sx={{ p: 1.5 }}>
      <Button
        fullWidth
        variant="outlined"
        disabled={state.loadingMore}
        onClick={state.loadMore}
        sx={{ minHeight: 40, textTransform: 'none', ...BUTTON_FOCUS_RING }}
        data-testid="integration-failures-load-more"
      >
        {state.loadingMore ? messages.loading : messages.loadMore}
      </Button>
    </Box>
  );
}

/** The failures list: one row per integration + operation + error + outcome, as the reader orders them. */
export function FailureList(props: FailureListProps): JSX.Element {
  const { state, messages } = props;
  if (state.status === 'loading') {
    return <StateMessage kind="loading" text={messages.loading} testId="integration-failures-loading" />;
  }
  if (state.status === 'error') {
    return (
      <StateMessage
        kind="error"
        text={messages.loadFailed}
        actions={[{ label: messages.retry, onClick: state.retry }]}
        testId="integration-failures-error"
      />
    );
  }
  if (state.groups.length === 0) {
    const actions = widerWindows(props.hours).map((hours) => ({
      label: messages.widenWindow(hours),
      onClick: () => props.onHours(hours),
      testId: `integration-failures-widen-${hours}`,
    }));
    return <StateMessage kind="empty" text={messages.empty(props.hours)} actions={actions} testId="integration-failures-empty" />;
  }
  return (
    <Paper variant="outlined" sx={{ overflow: 'hidden', minWidth: 0 }} data-testid="integration-failures-list">
      <Box component="ul" aria-label={messages.title} sx={{ listStyle: 'none', m: 0, p: 0 }}>
        {state.groups.map((group) => {
          const key = groupKey(group);
          return (
            <GroupRow
              key={key}
              group={group}
              selected={key === props.selectedKey}
              focus={key === props.focusKey}
              onSelect={props.onSelect}
              messages={messages}
              integrationName={props.integrationName}
              tenantName={props.tenantName}
              now={props.now}
            />
          );
        })}
      </Box>
      <LoadMore state={state} messages={messages} />
    </Paper>
  );
}
