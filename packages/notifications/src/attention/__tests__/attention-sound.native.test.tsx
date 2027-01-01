import { cleanup, renderHook } from '@testing-library/react';
import { AppState, Vibration } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';

import * as webSound from '../react/attention-sound';
import { useAttentionAlerts } from '../react/alerts';
import * as sound from '../react/attention-sound.native';
import * as vibration from '../react/attention-vibration.native';

import { entry, openQueue, OwnPlayer } from './alerts-fixture';

let vibrate: MockInstance<typeof Vibration.vibrate>;
const appIs = (state: string): void => {
  Object.defineProperty(AppState, 'currentState', { get: () => state, configurable: true });
};

beforeEach(() => {
  vibrate = vi.spyOn(Vibration, 'vibrate').mockReturnValue(undefined);
  appIs('active');
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("the phone's sound and vibration", () => {
  it('are the files the phone resolves', () => {
    expect(webSound.playAttentionSound).toBe(sound.playAttentionSound);
    expect(useAttentionAlerts).toBeTypeOf('function');
  });

  it("play through the host's player, as loud as the worse of two arrivals", () => {
    const play = vi.fn();
    openQueue({ play }).arrive(entry('a', 'calm'), entry('b', 'spent'));
    expect(play.mock.calls).toEqual([['spent']]);
    expect(vibrate.mock.calls).toEqual([[[0, 300, 120, 300, 120, 300]]]);
  });

  it('play on a player that is an object of its own', () => {
    const player = new OwnPlayer();
    openQueue(player).arrive(entry('a', 'late'));
    expect(player.heard).toEqual(['late']);
  });

  it('buzz once for what is calm', () => {
    openQueue().arrive(entry('a', 'calm'));
    expect(vibrate.mock.calls).toEqual([[120]]);
  });

  it('only buzz when the host hands in no player, files or not', () => {
    openQueue({ urgent: '/u.mp3' }).arrive(entry('a', 'late'));
    expect(vibrate).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['throws', () => { throw new Error('no player'); }],
    ['rejects', async () => { throw new Error('refused'); }],
  ])('still buzz when the player %s, and nothing is left unhandled', async (_how, play) => {
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    openQueue({ play }).arrive(entry('a', 'late'));
    await new Promise((done) => setImmediate(done));
    process.off('unhandledRejection', unhandled);
    expect(vibrate).toHaveBeenCalledTimes(1);
    expect(unhandled).not.toHaveBeenCalled();
  });

  it('still play on a device that refuses to vibrate', () => {
    vi.spyOn(Vibration, 'vibrate').mockImplementation(() => {
      throw new Error('no VIBRATE permission');
    });
    const play = vi.fn();
    const queue = openQueue({ play });
    queue.arrive(entry('a', 'late'));
    queue.arrive(entry('a', 'late'), entry('b', 'late'));
    expect(play).toHaveBeenCalledTimes(2);
  });

  it('are silent in the background, and replay nothing on the way back', () => {
    const play = vi.fn();
    const queue = openQueue({ play });
    appIs('background');
    queue.arrive(entry('a', 'late'));
    appIs('active');
    queue.arrive(entry('a', 'late'));
    expect(play).not.toHaveBeenCalled();
    expect(vibrate).not.toHaveBeenCalled();

    queue.arrive(entry('a', 'late'), entry('b', 'calm'));
    expect(play.mock.calls).toEqual([['calm']]);
  });

  it('go on under a call banner, when iOS says inactive', () => {
    const play = vi.fn();
    appIs('inactive');
    openQueue({ play }).arrive(entry('a', 'late'));
    expect(play).toHaveBeenCalledTimes(1);
    expect(vibrate).toHaveBeenCalledTimes(1);
  });

  it('let a play in flight end by itself after the button is gone', async () => {
    const player = new AbortController();
    const inFlight = () =>
      new Promise<void>((_done, reject) => {
        player.signal.addEventListener('abort', () => reject(new Error('player released')));
      });
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    const queue = openQueue({ play: inFlight });
    queue.arrive(entry('a', 'late'));
    queue.unmount();
    player.abort();
    await new Promise((done) => setImmediate(done));
    process.off('unhandledRejection', unhandled);
    expect(unhandled).not.toHaveBeenCalled();
  });

  it('say the device can vibrate', () => {
    expect(vibration.canVibrate()).toBe(true);
    expect(renderHook(() => vibration.useCanVibrate()).result.current).toBe(true);
  });
});
