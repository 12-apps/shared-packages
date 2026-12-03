import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import type { IntegrationAttempt } from '@12-apps/integration-log';
import type { JSX } from 'react';

import { bodyText, requestHead, responseHead } from './format';
import type { IntegrationDiagnosticsMessages } from './messages';

/**
 * A monospace block that wraps instead of scrolling sideways: the prototype's
 * `pre`. Its height is capped and it scrolls on its own, so a large request
 * never buries the response under it; it takes keyboard focus to be scrolled.
 */
function Block({ text, label, testId }: { text: string; label: string; testId: string }): JSX.Element {
  return (
    <Box
      component="pre"
      data-testid={testId}
      tabIndex={0}
      aria-label={label}
      sx={{
        m: 0,
        p: 1.25,
        fontFamily: 'ui-monospace, Menlo, monospace',
        fontSize: '0.75rem',
        lineHeight: 1.5,
        whiteSpace: 'pre-wrap',
        overflowWrap: 'anywhere',
        maxHeight: { xs: '45vh', md: '60vh' },
        overflowY: 'auto',
        '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: '1px' },
        bgcolor: 'action.hover',
        border: 1,
        borderColor: 'divider',
        borderRadius: 1.5,
      }}
    >
      {text}
    </Box>
  );
}

function Column({ label, text, testId }: { label: string; text: string; testId: string }): JSX.Element {
  return (
    // 240px: two columns fit side by side in the detail from 900px wide (1024 included).
    <Box sx={{ flex: '1 1 240px', minWidth: 0 }}>
      <Typography variant="caption" color="text.secondary" component="div" sx={{ fontSize: '0.75rem' }}>
        {label}
      </Typography>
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
    <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'stretch', gap: 1.5 }} data-testid="integration-exchange">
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
