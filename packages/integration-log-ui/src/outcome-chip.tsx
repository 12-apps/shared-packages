import Chip from '@mui/material/Chip';
import type { AttemptDirection, AttemptOutcome } from '@12-apps/integration-log';
import type { JSX } from 'react';

import type { IntegrationDiagnosticsMessages } from './messages';

const COLOR: Readonly<Record<AttemptOutcome, 'success' | 'error' | 'warning'>> = {
  ok: 'success',
  failure: 'error',
  timeout: 'error',
  refused: 'warning',
};

/** True for an inbound delivery we refused: the row that must never read as the provider's call. */
export function isRefusedInbound(outcome: AttemptOutcome, direction: AttemptDirection): boolean {
  return outcome === 'refused' && direction === 'inbound';
}

export interface OutcomeChipProps {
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
    <Chip
      size="small"
      color={COLOR[outcome]}
      variant={refused ? 'filled' : 'outlined'}
      label={messages.outcome[outcome]}
      data-testid={testId}
      data-outcome={outcome}
      sx={{ fontWeight: refused ? 700 : 400, flex: 'none' }}
    />
  );
}
