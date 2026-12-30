import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { OutcomeChip } from '../outcome-chip';
import { PT_BR_INTEGRATION_DIAGNOSTICS_MESSAGES as MESSAGES } from '../pt-BR';
import { StateMessage } from '../state-message';

afterEach(cleanup);

/** The two small pieces every state of the screen is drawn with, through the native renderer. */
describe('the native pieces', () => {
  it('draws each outcome with its word', () => {
    render(<OutcomeChip outcome="refused" messages={MESSAGES} testId="outcome" />);
    expect(screen.getByTestId('outcome').textContent).toBe(MESSAGES.outcome.refused);
  });

  it('announces a failure and runs its next step', () => {
    const retry = vi.fn();
    render(
      <StateMessage kind="error" text="Falhou" testId="state" actions={[{ label: 'Tentar', onClick: retry, testId: 'retry' }]} />,
    );
    expect(screen.getByRole('alert')).toBe(screen.getByTestId('state'));
    fireEvent.click(screen.getByTestId('retry'));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('keeps the spinner out of the accessibility tree while it loads', () => {
    render(<StateMessage kind="loading" text="Carregando" testId="state" />);
    expect(screen.getByRole('status').textContent).toBe('Carregando');
    expect(screen.queryAllByRole('progressbar')).toHaveLength(0);
  });
});
