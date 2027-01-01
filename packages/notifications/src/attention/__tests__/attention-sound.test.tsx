// @vitest-environment jsdom
import { cleanup, fireEvent } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { playAttentionSound, unlockAttentionAudio } from '../react/attention-sound';

import { entry, openQueue } from './alerts-fixture';

/** The browser's sound: the files and the tones, and a host's own player in their place. */
const notes: number[] = [];
const node = { connect: (next: unknown) => next };
const ramp = { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() };
const woken = vi.fn();

// One class for the whole file: the page shares one audio context and keeps it.
class FakeAudioContext {
  currentTime = 0;
  destination = node;
  state = 'running';
  resume = async (): Promise<void> => undefined;
  constructor() {
    woken();
  }
  createGain = () => ({ ...node, gain: ramp });
  createOscillator = () => {
    const frequency = { value: 0 };
    return { ...node, type: '', frequency, start: () => notes.push(frequency.value), stop: vi.fn() };
  };
}

const play = vi.fn<() => Promise<void>>();
const files: string[] = [];
class FakeAudio {
  currentTime = 0;
  muted = false;
  pause = vi.fn();
  play = play;
  constructor(url: string) {
    files.push(url);
  }
}

const vibrate = vi.fn();

beforeEach(() => {
  notes.length = 0;
  files.length = 0;
  play.mockReset().mockResolvedValue(undefined);
  vibrate.mockReset();
  woken.mockClear();
  vi.stubGlobal('AudioContext', FakeAudioContext);
  vi.stubGlobal('Audio', FakeAudio);
  Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('a host that plays the sounds itself, in a browser', () => {
  it('is asked once per announcement, and no file, tone or audio context is used', () => {
    const own = vi.fn();
    const queue = openQueue({ play: own, urgent: '/u.mp3', calm: '/c.mp3' });
    fireEvent.click(document.body);
    queue.arrive(entry('a', 'late'));
    queue.arrive(entry('a', 'late'), entry('b', 'calm'));

    expect(own.mock.calls).toEqual([['late'], ['calm']]);
    expect([files, notes]).toEqual([[], []]);
    expect(woken).not.toHaveBeenCalled();
  });

  it('wakes nothing when the host unlocks by hand', () => {
    unlockAttentionAudio({ play: vi.fn(), urgent: '/by-hand.mp3' });
    expect(files).toEqual([]);
    expect(woken).not.toHaveBeenCalled();
  });

  it.each([
    ['throws', () => { throw new Error('no player'); }],
    ['rejects', async () => { throw new Error('refused'); }],
  ])('still vibrates when its player %s, and nothing is left unhandled', async (_how, own) => {
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    openQueue({ play: own }).arrive(entry('a', 'spent'));
    await new Promise((done) => setImmediate(done));
    process.off('unhandledRejection', unhandled);

    expect(vibrate.mock.calls).toEqual([[[300, 120, 300, 120, 300]]]);
    expect(unhandled).not.toHaveBeenCalled();
  });
});

describe('a host with no player of its own, in a browser', () => {
  it('hears the tones: three for what is urgent, two for what is calm', () => {
    playAttentionSound('late');
    playAttentionSound('calm');
    expect(notes).toEqual([988, 988, 784, 660, 880]);
  });

  it('hears its own file in place of a tone', () => {
    playAttentionSound('calm', { calm: '/calm.mp3' });
    expect([files, notes]).toEqual([['/calm.mp3'], []]);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('rings once for two arrivals, as the worse of them', () => {
    openQueue().arrive(entry('a', 'calm'), entry('b', 'late'));
    expect(notes).toEqual([988, 988, 784]);
    expect(vibrate).toHaveBeenCalledTimes(1);
  });

  it('rings in a hidden tab', () => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    openQueue().arrive(entry('a', 'late'));
    expect(notes).toEqual([988, 988, 784]);
  });

  it('goes on when the browser refuses the file', async () => {
    const refused = vi.fn(async () => {
      throw new Error('NotAllowedError');
    });
    vi.stubGlobal('Audio', class extends FakeAudio { play = refused; });
    openQueue({ urgent: '/refused.mp3' }).arrive(entry('a', 'late'));
    await new Promise((done) => setImmediate(done));
    expect(refused).toHaveBeenCalledTimes(1);
    expect(vibrate).toHaveBeenCalledTimes(1);
  });

  it('leaves no listener behind when it unmounts', () => {
    const { unmount } = openQueue({ urgent: '/left.mp3' });
    unmount();
    fireEvent.click(document.body);
    expect(files).toEqual([]);
  });
});

describe('a browser that cannot vibrate', () => {
  it('still rings', () => {
    Object.defineProperty(navigator, 'vibrate', { value: undefined, configurable: true });
    openQueue().arrive(entry('a', 'late'));
    expect(notes).toEqual([988, 988, 784]);
  });
});
