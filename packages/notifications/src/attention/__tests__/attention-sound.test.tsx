// @vitest-environment jsdom
import { cleanup, fireEvent, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { playAttentionSound, unlockAttentionAudio } from '../react/attention-sound';
import { canVibrate, useCanVibrate } from '../react/attention-vibration';

import { entry, openQueue, OwnPlayer } from './alerts-fixture';

/** The browser's sound: the files and the tones, and a host's own player in their place. */
const notes: number[] = [];
const waves: string[] = [];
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
    return {
      ...node,
      type: '',
      frequency,
      start() {
        notes.push(frequency.value);
        waves.push(this.type);
      },
      stop: vi.fn(),
    };
  };
}

const play = vi.fn<() => Promise<void>>();
const files: string[] = [];
const players: FakeAudio[] = [];
class FakeAudio {
  currentTime = 0;
  muted = false;
  pause = vi.fn();
  play = play;
  constructor(url: string) {
    files.push(url);
    players.push(this);
  }
}

/** The player made first in this test. */
function firstPlayer(): FakeAudio {
  const [first] = players;
  if (first === undefined) throw new Error('no player was made');
  return first;
}
const wavesHeard = (): string[] => [...waves];

const vibrate = vi.fn();

beforeEach(() => {
  notes.length = 0;
  waves.length = 0;
  files.length = 0;
  players.length = 0;
  ramp.setValueAtTime.mockClear();
  ramp.exponentialRampToValueAtTime.mockClear();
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
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('a host that plays the sounds itself, in a browser', () => {
  it('may hand in a player that is an object of its own', () => {
    const player = new OwnPlayer();
    openQueue(player).arrive(entry('a', 'late'));
    expect(player.heard).toEqual(['late']);
  });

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

/** Lets a play that was started settle. */
const settled = (): Promise<void> => new Promise((done) => setImmediate(done));

describe("a host's sound files, in a browser that waits for a gesture", () => {
  it('are played muted once on the first tap, and that same player rings later', async () => {
    const queue = openQueue({ urgent: '/primed.mp3' });
    fireEvent.click(document.body);
    const player = firstPlayer();
    expect(player.muted).toBe(true);
    player.currentTime = 3;
    await settled();
    expect(player).toMatchObject({ muted: false, currentTime: 0 });
    expect(player.pause).toHaveBeenCalledTimes(1);

    fireEvent.click(document.body);
    player.currentTime = 3;
    queue.arrive(entry('a', 'late'));
    expect(files).toEqual(['/primed.mp3']);
    expect(player.currentTime).toBe(0);
    expect(play).toHaveBeenCalledTimes(2);
  });

  it('are both made ready, and not by a finger that only came down', () => {
    openQueue({ urgent: '/urgent-down.mp3', calm: '/calm-down.mp3' });
    fireEvent(document.body, Object.assign(new Event('pointerdown', { bubbles: true }), { pointerType: 'touch' }));
    expect(files).toEqual([]);
    fireEvent(document.body, Object.assign(new Event('pointerdown', { bubbles: true }), { pointerType: 'mouse' }));
    expect(files).toEqual(['/urgent-down.mp3', '/calm-down.mp3']);
  });

  it('go on being tried while one of the two is refused', async () => {
    vi.stubGlobal('Audio', class extends FakeAudio {
      constructor(url: string) {
        super(url);
        this.play = vi.fn(async () => {
          if (url === '/refused-calm.mp3') throw new Error('NotAllowedError');
        });
      }
    });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    openQueue({ urgent: '/ready-urgent.mp3', calm: '/refused-calm.mp3' });
    fireEvent.click(document.body);
    await settled();
    // The page looks whether both are ready a moment after the tap.
    vi.advanceTimersByTime(1000);
    vi.useRealTimers();
    fireEvent.click(document.body);
    expect(files).toEqual(['/ready-urgent.mp3', '/refused-calm.mp3', '/refused-calm.mp3']);
  });

  it('are given up after three refusals', async () => {
    vi.stubGlobal('Audio', class extends FakeAudio {
      play = vi.fn(async () => {
        throw new Error('NotAllowedError');
      });
    });
    openQueue({ calm: '/never.mp3' });
    for (const _tap of [1, 2, 3, 4, 5]) {
      fireEvent.click(document.body);
      await settled();
    }
    expect(files).toEqual(['/never.mp3', '/never.mp3', '/never.mp3']);
  });
});

describe('the tones of a browser', () => {
  it('share one audio context, and keep their wave and loudness', () => {
    playAttentionSound('calm');
    expect(wavesHeard()).toEqual(['sine', 'sine']);
    expect(ramp.setValueAtTime.mock.calls).toEqual([[0.0001, 0], [0.0001, 0.16]]);
    expect(ramp.exponentialRampToValueAtTime.mock.calls.slice(0, 2)).toEqual([[0.25, 0.02], [0.0001, 0.18]]);
    playAttentionSound('late');
    expect(wavesHeard().slice(2)).toEqual(['square', 'square', 'square']);
    expect(ramp.exponentialRampToValueAtTime.mock.calls[4]).toEqual([0.12, 0.02]);
    expect(woken.mock.calls.length).toBeLessThanOrEqual(1);
  });
});

describe('the vibration of a browser', () => {
  it('is one short buzz for what is calm', () => {
    openQueue().arrive(entry('a', 'calm'));
    expect(vibrate.mock.calls).toEqual([[[120]]]);
  });

  it('is offered where the pointer is a finger and the device can', () => {
    expect(renderHook(() => useCanVibrate()).result.current).toBe(true);
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    expect(canVibrate()).toBe(false);
  });
});

describe('a browser that cannot vibrate', () => {
  it('still rings', () => {
    Object.defineProperty(navigator, 'vibrate', { value: undefined, configurable: true });
    expect(canVibrate()).toBe(false);
    openQueue().arrive(entry('a', 'late'));
    expect(notes).toEqual([988, 988, 784]);
  });
});
