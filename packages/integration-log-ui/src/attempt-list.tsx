import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Typography from '@mui/material/Typography';
import type { IntegrationAttempt } from '@12-apps/integration-log';
import type { JSX } from 'react';

import { Breakable } from './breakable';
import type { IntegrationDiagnosticsMessages } from './messages';
import { INSET_FOCUS_RING } from './segmented';

interface AttemptListProps {
  attempts: readonly IntegrationAttempt[];
  /** The group holds more attempts than were read: the list says it shows the newest only. */
  truncated: boolean;
  /** The group's own count, for the heading. */
  total: number;
  selectedId: string;
  onSelect: (attempt: IntegrationAttempt) => void;
  messages: IntegrationDiagnosticsMessages;
  tenantName: (tenantId: string) => string | undefined;
  errorCode: (attempt: IntegrationAttempt) => string | null;
}

/** What one attempt says at a glance: when, which store, the HTTP status and the error's code and message. */
function attemptFacts(attempt: IntegrationAttempt, props: AttemptListProps): { head: string; message: string | null } {
  const { messages } = props;
  const status = attempt.response?.status;
  const head = [
    messages.time(attempt.startedAt),
    attempt.tenantId ? (props.tenantName(attempt.tenantId) ?? attempt.tenantId) : null,
    status === undefined ? null : messages.httpStatus(status),
    props.errorCode(attempt),
  ]
    .filter(Boolean)
    .join(' · ');
  return { head, message: attempt.error?.message ?? null };
}

function AttemptRow(props: { attempt: IntegrationAttempt; list: AttemptListProps }): JSX.Element {
  const { attempt, list } = props;
  const selected = attempt.id === list.selectedId;
  const { head, message } = attemptFacts(attempt, list);
  return (
    <Box component="li" sx={{ m: 0, p: 0 }}>
      <ButtonBase
        onClick={() => list.onSelect(attempt)}
        aria-current={selected ? 'true' : undefined}
        data-testid="integration-group-attempt"
        data-attempt-id={attempt.id}
        sx={{
          display: 'block',
          width: '100%',
          minWidth: 0,
          textAlign: 'left',
          px: 1.25,
          py: 0.75,
          borderBottom: 1,
          borderColor: 'divider',
          bgcolor: selected ? 'action.selected' : 'transparent',
          boxShadow: (theme) => (selected ? `inset 3px 0 ${theme.palette.primary.main}` : 'none'),
          ...INSET_FOCUS_RING,
        }}
      >
        <Typography
          component="span"
          display="block"
          variant="body2"
          fontWeight={selected ? 700 : 400}
          sx={{ overflowWrap: 'anywhere', fontVariantNumeric: 'tabular-nums' }}
        >
          <Breakable text={head} />
        </Typography>
        {message ? (
          <Typography component="span" display="block" variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
            {message}
          </Typography>
        ) : null}
      </ButtonBase>
    </Box>
  );
}

/**
 * Every attempt of the open group, newest first (FUT-6360): the group's row
 * counts them, this lists each one, and any of them opens below. A group of
 * one attempt draws no list: the detail under it is that attempt. The list
 * heading is an h2, as the attempt's own title under it (both under the
 * screen's h1).
 */
export function AttemptList(props: AttemptListProps): JSX.Element | null {
  const { attempts, messages } = props;
  // One attempt read and none left unread: the detail under it is the whole group.
  if (attempts.length < 2 && !props.truncated) return null;
  return (
    <Box sx={{ mb: 1.5 }} data-testid="integration-group-attempts">
      <Typography component="h2" variant="body2" fontWeight={700} sx={{ mb: 0.5 }}>
        {messages.groupAttempts(attempts.length, Math.max(props.total, attempts.length))}
      </Typography>
      <Box
        component="ul"
        aria-label={messages.groupAttemptsLabel}
        sx={{
          listStyle: 'none',
          m: 0,
          p: 0,
          border: 1,
          borderColor: 'divider',
          borderRadius: 1,
          // A group can hold hundreds: the list scrolls on its own, the exchange stays under it.
          maxHeight: 264,
          overflowY: 'auto',
        }}
      >
        {attempts.map((attempt) => (
          <AttemptRow key={attempt.id} attempt={attempt} list={props} />
        ))}
      </Box>
      {props.truncated ? (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }} data-testid="integration-group-attempts-truncated">
          {messages.groupAttemptsTruncated(attempts.length)}
        </Typography>
      ) : null}
    </Box>
  );
}
