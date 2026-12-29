import { Box } from '@12-apps/ui/layout/Box';
import { BoxButton } from '@12-apps/ui/layout/BoxButton';
import { Text } from '@12-apps/ui/typography/Text';
import type { IntegrationAttempt } from '@12-apps/integration-log';
import type { JSX } from 'react';

import { Breakable } from './breakable';
import type { IntegrationDiagnosticsMessages } from './messages';
import { EdgeBar, INSET_FOCUS_RING } from './selected-row';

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
    <Box component="li" direction="column" align="stretch">
      <BoxButton
        type="button"
        onClick={() => list.onSelect(attempt)}
        aria-current={selected ? 'true' : undefined}
        dataTestId="integration-group-attempt"
        data-attempt-id={attempt.id}
        position="relative"
        direction="column"
        align="stretch"
        width="100%"
        minWidth={0}
        px={1.25}
        py={0.75}
        bordered="bottom"
        bg={selected ? 'selected' : 'transparent'}
        cursor="pointer"
        focusRing={INSET_FOCUS_RING}
      >
        {selected ? <EdgeBar color="primary" width={3} /> : null}
        <Text size="sm" lineHeight={1.43} weight={selected ? 'bold' : 'normal'} align="start" tabularNums wrapAnywhere>
          <Breakable text={head} />
        </Text>
        {message ? (
          <Text size="sm" lineHeight={1.43} color="secondary" align="start" wrapAnywhere>
            {message}
          </Text>
        ) : null}
      </BoxButton>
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
    <Box mb={1.5} dataTestId="integration-group-attempts">
      <Box component="h2" m={0} mb={0.5}>
        <Text size="sm" lineHeight={1.43} weight="bold" align="start">
          {messages.groupAttempts(attempts.length, Math.max(props.total, attempts.length))}
        </Text>
      </Box>
      {/* A group can hold hundreds: the list scrolls on its own, the exchange stays under it. */}
      <Box component="ul" aria-label={messages.groupAttemptsLabel} m={0} p={0} bordered radius="1x" maxHeight={264} scroll>
        {attempts.map((attempt) => (
          <AttemptRow key={attempt.id} attempt={attempt} list={props} />
        ))}
      </Box>
      {props.truncated ? (
        <Box mt={0.5} dataTestId="integration-group-attempts-truncated">
          <Text size="sm" lineHeight={1.43} color="secondary" align="start">
            {messages.groupAttemptsTruncated(attempts.length)}
          </Text>
        </Box>
      ) : null}
    </Box>
  );
}
