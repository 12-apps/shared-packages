import { Box } from '@12-apps/ui/layout/Box';
import { useCompact } from '@12-apps/ui/layout/useCompact';
import { Text } from '@12-apps/ui/typography/Text';
import type { IntegrationAttempt } from '@12-apps/integration-log';
import type { JSX } from 'react';

import { bodyText, requestHead, responseHead } from './format';
import type { IntegrationDiagnosticsMessages } from './messages';
import { useWindowShare } from './platform';

const FOCUS_RING = { width: 2, offset: 1 } as const;

/**
 * A monospace block that wraps instead of scrolling sideways: the prototype's
 * `pre`. Its height is capped and it scrolls on its own, so a large request
 * never buries the response under it; it takes keyboard focus to be scrolled.
 */
function Block({ text, label, testId }: { text: string; label: string; testId: string }): JSX.Element {
  // 45% of a phone's height, 60% of a wider window's.
  const maxHeight = useWindowShare(useCompact(900) ? 0.45 : 0.6);
  return (
    <Box
      component="pre"
      dataTestId={testId}
      tabIndex={0}
      aria-label={label}
      m={0}
      p={1.25}
      maxHeight={maxHeight}
      scroll={maxHeight !== undefined}
      focusRing={FOCUS_RING}
      bg="hover"
      bordered
      radius="1.5x"
    >
      <Text family="mono" size="xs" lineHeight={1.5} align="start" preserveLines wrapAnywhere>
        {text}
      </Text>
    </Box>
  );
}

function Column({ label, text, testId }: { label: string; text: string; testId: string }): JSX.Element {
  return (
    // 240px: two columns fit side by side in the detail from 900px wide (1024 included).
    <Box grow={1} shrink={1} basis={240} minWidth={0}>
      <Text size="xs" lineHeight={1.66} color="secondary" align="start">
        {label}
      </Text>
      <Block text={text} label={label} testId={testId} />
    </Box>
  );
}

/** The request: its head and its redacted body, or the metadata-only note when no body was kept. */
function requestText(attempt: IntegrationAttempt, messages: IntegrationDiagnosticsMessages): string {
  const head = requestHead(attempt.request);
  const body = bodyText(attempt.request?.body) ?? messages.noBody;
  return head ? `${head}\n\n${body}` : body;
}

/** The response: status and duration first (the prototype's first line), then headers and body. */
function responseText(attempt: IntegrationAttempt, messages: IntegrationDiagnosticsMessages): string {
  const { response, error } = attempt;
  const status = response?.status;
  const statusLine = [
    status === undefined ? messages.noResponse : messages.httpStatus(status),
    messages.durationMs(attempt.durationMs),
  ].join('  ·  ');
  // The error class as the person reads it; the raw class stays in the copied text for support.
  const errorLine = error ? [messages.errorClass(error.class), error.code, error.message].filter(Boolean).join(' · ') : null;
  const parts = [statusLine, errorLine, responseHead(response)].filter(Boolean);
  if (response) parts.push(bodyText(response.body) ?? messages.noBody);
  return parts.join('\n\n');
}

interface ExchangePairProps {
  attempt: IntegrationAttempt;
  messages: IntegrationDiagnosticsMessages;
}

/**
 * The redacted request and the response side by side; they stack when the
 * pane is narrower than two 240px columns. An inbound delivery's labels say
 * who sent what: the provider sent the request, we sent the response.
 */
export function ExchangePair({ attempt, messages }: ExchangePairProps): JSX.Element {
  const inbound = attempt.direction === 'inbound';
  return (
    <Box direction="row" wrap align="stretch" gap={1.5} dataTestId="integration-exchange">
      <Column
        label={inbound ? messages.requestReceived : messages.requestSent}
        text={requestText(attempt, messages)}
        testId="integration-exchange-request"
      />
      <Column
        label={inbound ? messages.responseSent : messages.responseReceived}
        text={responseText(attempt, messages)}
        testId="integration-exchange-response"
      />
    </Box>
  );
}
