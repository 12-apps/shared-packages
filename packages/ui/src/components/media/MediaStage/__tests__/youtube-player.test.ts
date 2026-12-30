// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as videoEmbed from '../../VideoEmbed/VideoEmbed.core';
import type { StageFailReason } from '../MediaStage.base';
import { isVideoId, PLAYER_ORIGIN } from '../player-guard';
import { guardYouTube } from '../youtube-player';
import { FakePlayer, installFakeYouTube, removeFakeYouTube } from './fake-youtube';

const ID = 'dQw4w9WgXcQ';
const STALL_MS = 5000;

let host: HTMLDivElement;
const hostElement = (): HTMLDivElement => host;

beforeEach(() => {
  vi.useFakeTimers();
  removeFakeYouTube();
  installFakeYouTube();
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  host.remove();
  // The loader's pending request is module state: let one still waiting give up, so the next test starts clean.
  await vi.advanceTimersByTimeAsync(61_000);
  removeFakeYouTube();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Starts a guard and lets the (already available) API resolve into a player. */
async function start(id = ID) {
  const failSpy = vi.fn<(reason: StageFailReason) => void>();
  const playingSpy = vi.fn<(playing: boolean) => void>();
  const made = guardYouTube(host, id, { stallMs: STALL_MS, onFail: failSpy, onPlaying: playingSpy });
  await vi.advanceTimersByTimeAsync(0);
  return { release: made, onFail: failSpy, onPlaying: playingSpy, player: FakePlayer.instances[0] };
}

/** A little over the guard's settle time: YouTube's own title bar is gone by then. */
const SETTLE_MS = 4600;

describe('guardYouTube', () => {
  it('keeps the player hidden while YouTube draws its own title and buttons after a start', async () => {
    const { player, onPlaying } = await start();
    player?.ready();
    player?.emitState(1);
    for (let second = 1; second <= 4; second += 1) {
      if (player !== undefined) player.time = second;
      await vi.advanceTimersByTimeAsync(1000);
    }
    expect(onPlaying).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(600);
    expect(onPlaying).toHaveBeenCalledExactlyOnceWith(true);
  });

  it('starts the wait over when the player stops before it is over, and shows nothing after release', async () => {
    const { release, player, onPlaying } = await start();
    player?.ready();
    player?.emitState(1);
    await vi.advanceTimersByTimeAsync(3000);
    player?.emitState(2);
    player?.emitState(1);
    await vi.advanceTimersByTimeAsync(3000);
    expect(onPlaying).not.toHaveBeenCalled();
    release();
    await vi.advanceTimersByTimeAsync(SETTLE_MS);
    expect(onPlaying).not.toHaveBeenCalled();
  });

  it('turns the captions module off once the player is ready', async () => {
    const { player } = await start();
    player?.ready();
    expect(player?.unloadModule).toHaveBeenCalledWith('captions');
    expect(player?.unloadModule).toHaveBeenCalledWith('cc');
  });

  it('turns the captions module off again at every start, because the player loads it back on each pass', async () => {
    const { player } = await start();
    player?.ready();
    player?.unloadModule.mockClear();
    player?.emitState(1);
    expect(player?.unloadModule).toHaveBeenCalledWith('captions');
    expect(player?.unloadModule).toHaveBeenCalledWith('cc');
    player?.unloadModule.mockClear();
    player?.emitState(-1);
    player?.emitState(3);
    player?.emitState(1);
    expect(player?.unloadModule).toHaveBeenCalledWith('captions');
  });

  it('builds a muted player with no controls, no related videos, no captions and a one-video playlist loop', async () => {
    const { player } = await start();
    expect(player?.options.videoId).toBe(ID);
    expect(player?.options.host).toBe('https://www.youtube-nocookie.com');
    expect(player?.options.playerVars).toMatchObject({
      autoplay: 1,
      mute: 1,
      controls: 0,
      disablekb: 1,
      fs: 0,
      iv_load_policy: 3,
      cc_load_policy: 0,
      rel: 0,
      playsinline: 1,
      loop: 1,
      playlist: ID,
    });
    expect(hostElement().querySelectorAll('iframe')).toHaveLength(1);
  });

  it('mutes, plays and takes the frame out of the tab order when the player is ready', async () => {
    const { player } = await start();
    player?.ready();
    expect(player?.mute).toHaveBeenCalled();
    expect(player?.playVideo).toHaveBeenCalled();
    expect(player?.frame.tabIndex).toBe(-1);
    expect(player?.frame.getAttribute('aria-hidden')).toBe('true');
  });

  it.each([
    [2, 'invalid'],
    [5, 'error'],
    [100, 'unavailable'],
    [101, 'embed-blocked'],
    [150, 'embed-blocked'],
    [999, 'error'],
  ] as const)('maps the player error %i to %s, once, and destroys the player', async (code, reason) => {
    const { player, onFail } = await start();
    player?.ready();
    player?.emitError(code);
    player?.emitError(code);
    player?.emitError(2);
    expect(onFail).toHaveBeenCalledTimes(1);
    expect(onFail).toHaveBeenCalledWith(reason);
    expect(player?.destroy).toHaveBeenCalledTimes(1);
    expect(hostElement().querySelectorAll('iframe')).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(onFail).toHaveBeenCalledTimes(1);
  });

  it('reports a malformed id at once as invalid, and builds no player', async () => {
    const { onFail } = await start('short');
    expect(onFail).toHaveBeenCalledWith('invalid');
    expect(FakePlayer.instances).toHaveLength(0);
  });

  it('reports a player that is never ready as offline, within the stall budget', async () => {
    const { onFail } = await start();
    await vi.advanceTimersByTimeAsync(STALL_MS - 1);
    expect(onFail).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(onFail).toHaveBeenCalledExactlyOnceWith('offline');
  });

  it('reports a ready player that never moves as a stall', async () => {
    const { player, onFail } = await start();
    player?.ready();
    await vi.advanceTimersByTimeAsync(STALL_MS);
    expect(onFail).toHaveBeenCalledExactlyOnceWith('stall');
  });

  it('does not stall while the playhead moves, and tells the slot when frames show', async () => {
    const { player, onFail, onPlaying } = await start();
    player?.ready();
    player?.emitState(1);
    await vi.advanceTimersByTimeAsync(SETTLE_MS);
    expect(onPlaying).toHaveBeenLastCalledWith(true);
    for (let second = 1; second <= 12; second += 1) {
      if (player !== undefined) player.time = second;
      await vi.advanceTimersByTimeAsync(1000);
    }
    expect(onFail).not.toHaveBeenCalled();
  });

  it('counts a loop wrap (the playhead going back) as progress', async () => {
    const { player, onFail } = await start();
    player?.ready();
    player?.emitState(1);
    for (const time of [3, 0.2, 3, 0.2, 3, 0.2, 3, 0.2, 3, 0.2, 3]) {
      if (player !== undefined) player.time = time;
      await vi.advanceTimersByTimeAsync(1000);
    }
    expect(onFail).not.toHaveBeenCalled();
  });

  it('hides the player the moment a pass ends, restarts it from 0, and shows it only once YouTube\'s title bar is gone', async () => {
    const { player, onFail, onPlaying } = await start();
    player?.ready();
    player?.emitState(1);
    await vi.advanceTimersByTimeAsync(SETTLE_MS);
    player?.emitState(0);
    expect(onPlaying).toHaveBeenLastCalledWith(false);
    expect(player?.seekTo).toHaveBeenCalledWith(0, true);
    expect(player?.playVideo).toHaveBeenCalledTimes(2);
    player?.emitState(1);
    expect(onPlaying).toHaveBeenLastCalledWith(false);
    await vi.advanceTimersByTimeAsync(SETTLE_MS);
    expect(onPlaying).toHaveBeenLastCalledWith(true);
    expect(onFail).not.toHaveBeenCalled();
  });

  it('puts the poster up before the real loop wrap and brings the video back one settle time after it', async () => {
    const { player, onFail, onPlaying } = await start();
    if (player !== undefined) player.duration = 19;
    player?.ready();
    player?.emitState(1);
    for (let second = 1; second <= 16; second += 1) {
      if (player !== undefined) player.time = second;
      await vi.advanceTimersByTimeAsync(1000);
    }
    expect(onPlaying).toHaveBeenLastCalledWith(true);
    // The last second: the playhead is read twice, and the poster is up before the wrap.
    if (player !== undefined) player.time = 18.2;
    await vi.advanceTimersByTimeAsync(500);
    expect(onPlaying).toHaveBeenLastCalledWith(false);
    if (player !== undefined) player.time = 19;
    await vi.advanceTimersByTimeAsync(500);
    // The real player never sends ENDED: unstarted, buffering, playhead 0, playing.
    player?.wrap();
    expect(onPlaying).toHaveBeenLastCalledWith(false);
    await vi.advanceTimersByTimeAsync(SETTLE_MS - 1000);
    expect(onPlaying).toHaveBeenLastCalledWith(false);
    await vi.advanceTimersByTimeAsync(1000);
    expect(onPlaying).toHaveBeenLastCalledWith(true);
    expect(player?.seekTo).not.toHaveBeenCalled();
    expect(onFail).not.toHaveBeenCalled();
  });

  it('shows the poster again when the playhead jumps back with no state change at all', async () => {
    const { player, onPlaying } = await start();
    if (player !== undefined) player.duration = 19;
    player?.ready();
    player?.emitState(1);
    await vi.advanceTimersByTimeAsync(SETTLE_MS);
    expect(onPlaying).toHaveBeenLastCalledWith(true);
    for (const time of [5, 10, 15, 18.5]) {
      if (player !== undefined) player.time = time;
      await vi.advanceTimersByTimeAsync(1000);
    }
    expect(onPlaying).toHaveBeenLastCalledWith(false);
    if (player !== undefined) player.time = 0.3;
    await vi.advanceTimersByTimeAsync(500);
    expect(onPlaying).toHaveBeenLastCalledWith(false);
    await vi.advanceTimersByTimeAsync(SETTLE_MS);
    expect(onPlaying).toHaveBeenLastCalledWith(true);
  });

  describe('a duration that does not end the video', () => {
    /** Moves the playhead to `time`, then lets `ms` pass (two playhead reads at the default). */
    async function moveTo(player: FakePlayer | undefined, time: number, ms = 1000): Promise<void> {
      if (player !== undefined) player.time = time;
      await vi.advanceTimersByTimeAsync(ms);
    }

    it('shows a live stream whose duration is behind its playhead, and keeps it shown', async () => {
      const { player, onFail, onPlaying } = await start();
      if (player !== undefined) {
        player.duration = 10_798_303.6;
        player.time = 10_798_303;
      }
      player?.ready();
      player?.emitState(1);
      for (let second = 1; second <= 120; second += 1) await moveTo(player, 10_798_303 + second);
      expect(onPlaying).toHaveBeenLastCalledWith(true);
      expect(onPlaying).not.toHaveBeenCalledWith(false);
      expect(onFail).not.toHaveBeenCalled();
    });

    it('brings a live stream back when its playhead reaches the fixed duration an hour later', async () => {
      const { player, onFail, onPlaying } = await start();
      if (player !== undefined) player.duration = 3700;
      player?.ready();
      player?.emitState(1);
      for (let time = 100; time <= 3690; time += 10) await moveTo(player, time);
      expect(onPlaying).toHaveBeenLastCalledWith(true);
      // The duration is reached and passed: the poster may come up, but never for good.
      for (let time = 3700; time <= 3760; time += 1) await moveTo(player, time);
      expect(onPlaying).toHaveBeenLastCalledWith(true);
      expect(onFail).not.toHaveBeenCalled();
    });

    it('brings the video back when the duration grows while the poster is up', async () => {
      const { player, onPlaying } = await start();
      if (player !== undefined) player.duration = 600;
      player?.ready();
      player?.emitState(1);
      for (let time = 100; time <= 599; time += 100) await moveTo(player, time);
      await moveTo(player, 599.5);
      expect(onPlaying).toHaveBeenLastCalledWith(false);
      if (player !== undefined) player.duration = 1200;
      await moveTo(player, 600.5);
      await vi.advanceTimersByTimeAsync(SETTLE_MS);
      expect(onPlaying).toHaveBeenLastCalledWith(true);
    });

    it('never raises the poster for a duration of 0, and raises it once the duration is real', async () => {
      const { player, onPlaying } = await start();
      player?.ready();
      player?.emitState(1);
      await vi.advanceTimersByTimeAsync(SETTLE_MS);
      for (const time of [5, 10, 18.5]) await moveTo(player, time);
      expect(onPlaying).not.toHaveBeenCalledWith(false);
      if (player !== undefined) player.duration = 19;
      await moveTo(player, 18.6);
      expect(onPlaying).toHaveBeenLastCalledWith(false);
    });

    it('still holds the poster across a wrap when the duration is a little shorter than the last position', async () => {
      const { player, onPlaying } = await start();
      if (player !== undefined) player.duration = 19;
      player?.ready();
      player?.emitState(1);
      await vi.advanceTimersByTimeAsync(SETTLE_MS);
      for (const time of [10, 18.5, 19.4]) await moveTo(player, time);
      expect(onPlaying).toHaveBeenLastCalledWith(false);
      player?.wrap();
      await vi.advanceTimersByTimeAsync(SETTLE_MS - 1000);
      expect(onPlaying).toHaveBeenLastCalledWith(false);
      await vi.advanceTimersByTimeAsync(1000);
      expect(onPlaying).toHaveBeenLastCalledWith(true);
    });

    it('keeps the poster through a wrap that comes late because the player buffers at the end', async () => {
      const { player, onPlaying } = await start();
      if (player !== undefined) player.duration = 19;
      player?.ready();
      player?.emitState(1);
      await vi.advanceTimersByTimeAsync(SETTLE_MS);
      for (const time of [10, 18.5, 19]) await moveTo(player, time);
      player?.emitState(3);
      await vi.advanceTimersByTimeAsync(4000);
      expect(onPlaying).toHaveBeenLastCalledWith(false);
      player?.wrap();
      await vi.advanceTimersByTimeAsync(SETTLE_MS - 500);
      expect(onPlaying).toHaveBeenLastCalledWith(false);
      await vi.advanceTimersByTimeAsync(500);
      expect(onPlaying).toHaveBeenLastCalledWith(true);
    });
  });

  it('hides the player on a pause or a cue, and keeps it while buffering', async () => {
    const { player, onPlaying } = await start();
    player?.ready();
    player?.emitState(1);
    await vi.advanceTimersByTimeAsync(SETTLE_MS);
    player?.emitState(3);
    expect(onPlaying).toHaveBeenLastCalledWith(true);
    player?.emitState(2);
    expect(onPlaying).toHaveBeenLastCalledWith(false);
    player?.emitState(5);
    expect(onPlaying).toHaveBeenLastCalledWith(false);
  });

  describe('a picture that stands still', () => {
    /** The network runs dry, or is back, `ms` later. */
    async function buffer(player: FakePlayer | undefined, dry: boolean, ms: number): Promise<void> {
      player?.freeze(dry);
      player?.emitState(dry ? 3 : 1);
      await vi.advanceTimersByTimeAsync(ms);
    }
    async function playing(ms: number) {
      const made = await start();
      made.player?.ready();
      made.player?.emitState(1);
      await vi.advanceTimersByTimeAsync(ms);
      return made;
    }

    it('is never shown when the start runs dry: half a second of video, then a long buffer', async () => {
      const { player, onPlaying } = await playing(500);
      await buffer(player, true, 4900);
      expect(onPlaying).not.toHaveBeenCalled();
    });

    it('waits a whole settle again after a long buffer at the start', async () => {
      const { player, onPlaying } = await playing(3000);
      await buffer(player, true, 2000);
      await buffer(player, false, 4400);
      expect(onPlaying).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(700);
      expect(onPlaying.mock.calls).toEqual([[true]]);
    });

    it('goes on with the count after a hiccup at the start, which it does not count', async () => {
      const { player, onPlaying } = await playing(3000);
      await buffer(player, true, 1000);
      await buffer(player, false, 1300);
      expect(onPlaying).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(800);
      expect(onPlaying.mock.calls).toEqual([[true]]);
    });

    it('counts only up to the last time it was seen to move', async () => {
      const { player, onPlaying } = await playing(3000);
      player?.freeze(true);
      await vi.advanceTimersByTimeAsync(600);
      player?.freeze(false);
      await vi.advanceTimersByTimeAsync(1800);
      expect(onPlaying).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(200);
      expect(onPlaying.mock.calls).toEqual([[true]]);
    });

    it('is taken off the screen after a moment, and shown again a settle after it moves', async () => {
      const { player, onPlaying } = await playing(SETTLE_MS);
      await buffer(player, true, 1300);
      expect(onPlaying.mock.calls).toEqual([[true]]);
      await vi.advanceTimersByTimeAsync(700);
      expect(onPlaying.mock.calls).toEqual([[true], [false]]);
      await buffer(player, false, 4400);
      expect(onPlaying).toHaveBeenCalledTimes(2);
      await vi.advanceTimersByTimeAsync(700);
      expect(onPlaying.mock.calls).toEqual([[true], [false], [true]]);
    });

    it('is taken off the screen when the player says it plays and does not', async () => {
      const { player, onPlaying } = await playing(SETTLE_MS);
      player?.freeze(true);
      await vi.advanceTimersByTimeAsync(2000);
      expect(onPlaying.mock.calls).toEqual([[true], [false]]);
    });

    it('stays through a hiccup, whose length does not add to the next one', async () => {
      const { player, onPlaying } = await playing(SETTLE_MS);
      for (let time = 0; time < 4; time += 1) {
        await buffer(player, true, 1000);
        await buffer(player, false, 1000);
      }
      expect(onPlaying.mock.calls).toEqual([[true]]);
    });
  });

  it('does not count the time the page is hidden, and plays again when it is back', async () => {
    const { player, onFail } = await start();
    player?.ready();
    player?.emitState(1);
    player?.freeze(true);
    const visibility = vi.spyOn(document, 'visibilityState', 'get');
    visibility.mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(onFail).not.toHaveBeenCalled();
    player?.playVideo.mockClear();
    visibility.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(0);
    expect(player?.playVideo).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(STALL_MS);
    expect(onFail).toHaveBeenCalledExactlyOnceWith('stall');
  });

  it('release is silent, destroys the player, removes the frame and ignores later events', async () => {
    const { release, player, onFail, onPlaying } = await start();
    player?.ready();
    player?.emitState(1);
    onPlaying.mockClear();
    release();
    release();
    expect(player?.destroy).toHaveBeenCalledTimes(1);
    expect(host.childNodes).toHaveLength(0);
    player?.emitError(100);
    player?.emitState(1);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(onFail).not.toHaveBeenCalled();
    expect(onPlaying).not.toHaveBeenCalled();
  });

  it('leaves no timer behind once released, after a start was shown', async () => {
    const { release, player } = await start();
    player?.ready();
    player?.emitState(1);
    await vi.advanceTimersByTimeAsync(SETTLE_MS);
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    release();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('creates no player when released while the API is still loading', async () => {
    removeFakeYouTube();
    const onFail = vi.fn();
    const release = guardYouTube(host, ID, { stallMs: STALL_MS, onFail });
    release();
    installFakeYouTube();
    (window as unknown as { onYouTubeIframeAPIReady?: () => void }).onYouTubeIframeAPIReady?.();
    await vi.advanceTimersByTimeAsync(1000);
    expect(FakePlayer.instances).toHaveLength(0);
    expect(host.childNodes).toHaveLength(0);
    expect(onFail).not.toHaveBeenCalled();
  });

  it('still removes the iframe when destroy is not there yet (a player released before it is ready)', async () => {
    const { release, player } = await start();
    player?.destroy.mockImplementation(() => {
      throw new TypeError('player.destroy is not a function');
    });
    release();
    expect(host.childNodes).toHaveLength(0);
  });

  it('reports the API not loading as offline at once, and a later retry gets a clean attempt', async () => {
    removeFakeYouTube();
    const onFail = vi.fn<(reason: StageFailReason) => void>();
    guardYouTube(host, ID, { stallMs: STALL_MS, onFail });
    document.querySelector('script')?.dispatchEvent(new Event('error'));
    await vi.advanceTimersByTimeAsync(0);
    expect(onFail).toHaveBeenCalledExactlyOnceWith('offline');

    const second = vi.fn<(reason: StageFailReason) => void>();
    guardYouTube(host, ID, { stallMs: STALL_MS, onFail: second });
    expect(document.querySelectorAll('script')).toHaveLength(1);
    installFakeYouTube();
    (window as unknown as { onYouTubeIframeAPIReady?: () => void }).onYouTubeIframeAPIReady?.();
    await vi.advanceTimersByTimeAsync(0);
    expect(FakePlayer.instances).toHaveLength(1);
    expect(second).not.toHaveBeenCalled();
  });

  it('reports a script that never answers as offline within the stall budget', async () => {
    removeFakeYouTube();
    const onFail = vi.fn<(reason: StageFailReason) => void>();
    guardYouTube(host, ID, { stallMs: STALL_MS, onFail });
    await vi.advanceTimersByTimeAsync(STALL_MS);
    expect(onFail).toHaveBeenCalledExactlyOnceWith('offline');
  });
});

describe('what it holds in common with VideoEmbed', () => {
  it('is the same origin and the same rule for an id', () => {
    expect(PLAYER_ORIGIN).toBe(videoEmbed.PLAYER_ORIGIN);
    for (const id of [ID, 'abc_DEF-123', '', 'short', `${ID}x`, 'dQw4w9WgXc!', `${ID}\n`]) {
      expect(isVideoId(id), id).toBe(videoEmbed.isVideoId(id));
    }
  });
});
