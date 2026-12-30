// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PT_BR_RESEARCH_MESSAGES } from '../pt-BR';
import { ResearchRunScreen } from '../research-run-screen';
import { fakeClient } from './fake-client';

afterEach(cleanup);

const RETRY = 'Ler de novo';

/** The screen over a client whose every read fails, and the count of its reads. */
async function failedScreen(runRetry?: string): Promise<ReturnType<typeof vi.fn>> {
  const getRequest = vi.fn(() => Promise.reject(new Error('sem rede')));
  render(
    <ResearchRunScreen
      messages={{ ...PT_BR_RESEARCH_MESSAGES, runRetry }}
      client={fakeClient({ getRequest })}
      requestId="req-1"
    />,
  );
  await waitFor(() => expect(screen.queryByTestId('research-run-error')).not.toBeNull());
  expect(getRequest).toHaveBeenCalledTimes(1);
  return getRequest;
}

describe('a research that could not be read', () => {
  it('with the retry word, one press on the button reads once', async () => {
    const reads = await failedScreen(RETRY);
    const button = screen.getByTestId('research-run-retry');
    expect(button.textContent).toBe(RETRY);
    fireEvent.click(button);
    await waitFor(() => expect(screen.queryByTestId('research-run-retry')).not.toBeNull());
    expect(reads).toHaveBeenCalledTimes(2);
  });

  it('with the retry word, the banner around the button takes no click', async () => {
    const reads = await failedScreen(RETRY);
    fireEvent.click(screen.getByTestId('research-run-error'));
    await waitFor(() => expect(screen.queryByTestId('research-run-error')).not.toBeNull());
    expect(reads).toHaveBeenCalledTimes(1);
  });

  it('without the word, a click on the banner reads again', async () => {
    const reads = await failedScreen();
    expect(screen.queryAllByTestId('research-run-retry')).toHaveLength(0);
    fireEvent.click(screen.getByTestId('research-run-error'));
    await waitFor(() => expect(reads).toHaveBeenCalledTimes(2));
  });
});
