import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Chip from '@mui/material/Chip';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import type { FailureGroup } from '@12-apps/integration-log/query';
import type { JSX } from 'react';

import { groupKey } from './format';
import type { IntegrationDiagnosticsMessages } from './messages';
import { StateMessage } from './state-message';
import type { FailureGroupsState } from './use-diagnostics-data';

interface FailureListProps {
  state: FailureGroupsState;
  messages: IntegrationDiagnosticsMessages;
  hours: number;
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

function GroupRow(props: GroupRowProps): JSX.Element {
  const { group, selected, messages, integrationName, tenantName, now } = props;
  const when = messages.ago(Math.max(0, now.getTime() - group.lastSeen.getTime()));
  return (
    <ButtonBase
      onClick={() => props.onSelect(group)}
      autoFocus={props.focus}
      aria-pressed={selected}
      data-testid="integration-failure-group"
      sx={{
        display: 'block',
        width: '100%',
        textAlign: 'left',
        px: 1.75,
        py: 1.5,
        borderBottom: 1,
        borderColor: 'divider',
        bgcolor: selected ? 'action.selected' : 'background.paper',
        boxShadow: (theme) => (selected ? `inset 3px 0 ${theme.palette.primary.main}` : 'none'),
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Typography component="span" fontWeight={700} sx={{ flex: 1 }}>
          {integrationName(group.integration)} · {group.operation}
        </Typography>
        <Chip
          size="small"
          variant="outlined"
          label={messages.failureCount(group.count)}
          // error.dark keeps 4.5:1 on the selected row's grey too.
          sx={{ color: 'error.dark', borderColor: 'error.dark' }}
        />
      </Box>
      <Typography variant="body2">{messages.errorClass(group.errorClass)}</Typography>
      <Typography variant="body2" color="text.secondary">
        {[when, tenantName].filter(Boolean).join(' · ')}
      </Typography>
    </ButtonBase>
  );
}

/** The failures list: one row per integration + operation + error, as the reader orders them. */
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
        action={{ label: messages.retry, onClick: state.retry }}
        testId="integration-failures-error"
      />
    );
  }
  if (state.groups.length === 0) {
    return <StateMessage kind="empty" text={messages.empty(props.hours)} testId="integration-failures-empty" />;
  }
  return (
    <Paper variant="outlined" sx={{ overflow: 'hidden' }} data-testid="integration-failures-list">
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
      {state.canLoadMore || state.loadingMore ? (
        <Box sx={{ p: 1.5 }}>
          <Button
            fullWidth
            variant="outlined"
            disabled={state.loadingMore}
            onClick={state.loadMore}
            sx={{ minHeight: 40, textTransform: 'none' }}
            data-testid="integration-failures-load-more"
          >
            {state.loadingMore ? messages.loading : messages.loadMore}
          </Button>
        </Box>
      ) : null}
    </Paper>
  );
}
