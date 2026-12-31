import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ResearchHistoryList } from '../history-list';
import { PT_BR_RESEARCH_MESSAGES } from '../pt-BR';
import { requestView } from './fake-client';
import { NativeScreen } from './native-screen';

afterEach(cleanup);

const DONE = requestView({ id: 'done', latestRun: { id: 'run-1', status: 'COMPLETED', startedAt: null, finishedAt: null } });
const WAITING = requestView({ id: 'waiting', latestRun: null });

function renderList(): { onOpen: ReturnType<typeof vi.fn>; onRepeat: ReturnType<typeof vi.fn> } {
  const onOpen = vi.fn();
  const onRepeat = vi.fn();
  render(
    <NativeScreen>
      <ResearchHistoryList requests={[DONE, WAITING]} onOpen={onOpen} onRepeat={onRepeat} messages={PT_BR_RESEARCH_MESSAGES} />
    </NativeScreen>,
  );
  return { onOpen, onRepeat };
}

/** The recent researches through the native renderer. */
describe('the native history', () => {
  it('opens and repeats a finished research', () => {
    const { onOpen, onRepeat } = renderList();
    fireEvent.click(screen.getByTestId('research-history-open-done'));
    fireEvent.click(screen.getByTestId('research-history-repeat-done'));
    expect(onOpen).toHaveBeenCalledWith('done');
    expect(onRepeat).toHaveBeenCalledWith(DONE);
  });

  it('explains on a tap why a running research cannot be repeated, and repeats nothing', () => {
    const { onRepeat } = renderList();
    const repeats = screen.getAllByRole('button', { name: PT_BR_RESEARCH_MESSAGES.historyRepeat });
    const off = repeats.filter((one) => one.getAttribute('aria-disabled') === 'true');
    expect(off).toHaveLength(1);
    for (const one of off) fireEvent.click(one);
    expect(screen.getByRole('tooltip', { hidden: true }).textContent).toBe(PT_BR_RESEARCH_MESSAGES.historyRepeatRunningHint);
    expect(onRepeat).not.toHaveBeenCalled();
  });

  it('says a history could not be read, with a button that reads it again', () => {
    const onRetry = vi.fn();
    render(
      <NativeScreen>
        <ResearchHistoryList requests={[]} onOpen={vi.fn()} onRetry={onRetry} messages={PT_BR_RESEARCH_MESSAGES} />
      </NativeScreen>,
    );
    expect(screen.getByTestId('research-history-error').textContent).toContain(PT_BR_RESEARCH_MESSAGES.historyLoadFailed);
    fireEvent.click(screen.getByTestId('research-history-retry'));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
