import { vi } from 'vitest';

/**
 * A real jsdom `<video>` whose `play`, `pause` and `load` (unimplemented in jsdom)
 * are spies. `playResult` decides what `play()` answers; `release` is what the
 * suite reads to see the element was let go of.
 */
export interface FakeVideo {
  video: HTMLVideoElement;
  play: ReturnType<typeof vi.fn>;
  pause: ReturnType<typeof vi.fn>;
  load: ReturnType<typeof vi.fn>;
  /** Moves the playhead and fires `timeupdate`, as the engine does while playing. */
  tick: (seconds: number) => void;
}

export function fakeVideo(video: HTMLVideoElement, playResult: () => Promise<void> = () => Promise.resolve()): FakeVideo {
  const play = vi.fn(playResult);
  const pause = vi.fn();
  const load = vi.fn();
  Object.defineProperty(video, 'play', { value: play, configurable: true });
  Object.defineProperty(video, 'pause', { value: pause, configurable: true });
  Object.defineProperty(video, 'load', { value: load, configurable: true });
  let time = 0;
  Object.defineProperty(video, 'currentTime', { get: () => time, set: (next: number) => { time = next; }, configurable: true });
  return {
    video,
    play,
    pause,
    load,
    tick: (seconds: number) => {
      time = seconds;
      video.dispatchEvent(new Event('timeupdate'));
    },
  };
}

/** A `play()` rejection with the name a browser gives it. */
export function rejection(name: string): () => Promise<void> {
  return () => Promise.reject(Object.assign(new Error(name), { name }));
}
