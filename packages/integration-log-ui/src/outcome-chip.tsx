import type { AttemptDirection, AttemptOutcome } from '@12-apps/integration-log';
import { Chip } from '@12-apps/ui/data-display/Chip';
import { Box } from '@12-apps/ui/layout/Box';
import type { JSX } from 'react';

import type { IntegrationDiagnosticsMessages } from './messages';

const COLOR: Readonly<Record<AttemptOutcome, 'success' | 'danger' | 'warning'>> = {
  ok: 'success',
  failure: 'danger',
  timeout: 'danger',
  refused: 'warning',
};

/** True for an inbound delivery we refused: the row that must never read as the provider's call. */
export function isRefusedInbound(outcome: AttemptOutcome, direction: AttemptDirection): boolean {
  return outcome === 'refused' && direction === 'inbound';
}

interface OutcomeChipProps {
  outcome: AttemptOutcome;
  messages: IntegrationDiagnosticsMessages;
  testId?: string;
}

/**
 * The outcome, as the prototype's chip: soft green for ok, soft red for a
 * failure. A refusal is the one that stands out: SOLID amber and bold, so it
 * is never read as just another failure of the provider.
 */
export function OutcomeChip({ outcome, messages, testId }: OutcomeChipProps): JSX.Element {
  const refused = outcome === 'refused';
  return (
    <Box direction="row" shrink={0}>
      <Chip
        size="sm"
        color={COLOR[outcome]}
        variant={refused ? 'filled' : 'outlined'}
        weight={refused ? 'bold' : undefined}
        label={messages.outcome[outcome]}
        dataTestId={testId}
        data-outcome={outcome}
      />
    </Box>
  );
}
