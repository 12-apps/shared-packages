// @vitest-environment jsdom
import { cleanup, fireEvent, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** A page's audio context, asleep as a browser makes it before the first gesture. */
function sleepingContext() {
  const speaker = { name: 'speaker' };
  const resume = vi.fn(async () => undefined);
  const volume = { connect: vi.fn(), gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() } };
  const tone = { connect: vi.fn(() => volume), frequency: { value: 0 }, type: '', start: vi.fn(), stop: vi.fn() };
  const context = {
    state: 'suspended',
    currentTime: 5,
    destination: speaker,
    resume,
    createGain: () => volume,
    createOscillator: () => tone,
  };
  vi.stubGlobal('AudioContext', function AudioContext() {
    return context;
  });
  const becomes = (state: string): void => {
    context.state = state;
  };
  return { becomes, resume, volume, tone, speaker };
}

/** The page keeps one context for its life, so each test loads the page anew. */
const freshPage = () => import('../react/attention-sound');

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the audio context of a page', () => {
  it('is woken by every gesture until it runs, then no longer listened for', async () => {
    const { becomes, resume } = sleepingContext();
    const { useAttentionSound } = await freshPage();
    renderHook(() => useAttentionSound(undefined));

    fireEvent.click(document.body);
    vi.advanceTimersByTime(1000);
    fireEvent.click(document.body);
    expect(resume).toHaveBeenCalledTimes(2);

    becomes('running');
    vi.advanceTimersByTime(1000);
    becomes('suspended');
    fireEvent.click(document.body);
    expect(resume).toHaveBeenCalledTimes(2);
  });

  it('is woken by a sound that finds it asleep, and each tone reaches the speaker and ends', async () => {
    const { resume, volume, tone, speaker } = sleepingContext();
    const { playAttentionSound } = await freshPage();
    playAttentionSound('calm');

    expect(resume).toHaveBeenCalledTimes(1);
    expect(tone.connect.mock.calls).toEqual([[volume], [volume]]);
    expect(volume.connect.mock.calls).toEqual([[speaker], [speaker]]);
    expect(tone.start.mock.calls).toEqual([[5], [5.16]]);
    expect(tone.stop.mock.calls).toEqual([[5.2], [5.36]]);
  });
});
