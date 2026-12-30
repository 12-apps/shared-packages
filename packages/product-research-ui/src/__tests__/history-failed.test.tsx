// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ResearchMessages } from '../messages';
import { PT_BR_RESEARCH_MESSAGES } from '../pt-BR';
import { ResearchHomeScreen } from '../research-home-screen';
import { fakeClient, requestView } from './fake-client';

afterEach(cleanup);

const PAGE = { data: [requestView({ id: 'req-1' })], total: 1, page: 1, pageSize: 10 };

/** The home over a history whose first read fails and whose second answers. */
async function failedHome(words: Partial<ResearchMessages> = {}): Promise<ReturnType<typeof vi.fn>> {
  const listRequests = vi.fn().mockRejectedValueOnce(new Error('sem rede')).mockResolvedValue(PAGE);
  render(
    <ResearchHomeScreen
      client={fakeClient({ listRequests })}
      onOpenRequest={vi.fn()}
      messages={{ ...PT_BR_RESEARCH_MESSAGES, ...words }}
    />,
  );
  await waitFor(() => expect(screen.queryByTestId('research-history-error')).not.toBeNull());
  return listRequests;
}

describe('a history that could not be read', () => {
  it('says the read failed, never that there is no research yet', async () => {
    await failedHome();
    expect(screen.getByRole('alert').textContent).toContain('Não foi possível carregar as pesquisas recentes.');
    expect(screen.queryAllByTestId('research-history-empty')).toHaveLength(0);
  });

  it('reads again on a press of the button, and lists what came', async () => {
    const reads = await failedHome();
    const retry = screen.getByTestId('research-history-retry');
    expect(retry.textContent).toBe('Tentar de novo');
    fireEvent.click(retry);
    await waitFor(() => expect(screen.queryByTestId('research-history-req-1')).not.toBeNull());
    expect(reads).toHaveBeenCalledTimes(2);
    expect(screen.queryAllByTestId('research-history-error')).toHaveLength(0);
  });

  it('with a pack older than these words, uses the ones every pack has', async () => {
    await failedHome({ historyLoadFailed: undefined, historyRetry: undefined });
    expect(screen.getByRole('alert').textContent).toBe(PT_BR_RESEARCH_MESSAGES.runLoadFailed);
    expect(screen.queryAllByTestId('research-history-retry')).toHaveLength(0);
  });
});
