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
  Object.defineProperty(video, 'currentTime', { value: 0, configurable: true });
  return {
    video,
    play,
    pause,
    load,
    tick: (seconds: number) => {
      Object.defineProperty(video, 'currentTime', { value: seconds, configurable: true });
      video.dispatchEvent(new Event('timeupdate'));
    },
  };
}

/** A `play()` rejection with the name a browser gives it. */
export function rejection(name: string): () => Promise<void> {
  return () => Promise.reject(Object.assign(new Error(name), { name }));
}

/**
 * A `play()` that stays pending until the suite settles it, the way a real one
 * does while the engine opens the stream. `reject` settles it with a named error.
 */
export function pendingPlay(): { play: () => Promise<void>; reject: (name: string) => void } {
  const bus = new EventTarget();
  const promise = new Promise<void>((_, reject) => {
    bus.addEventListener('settle', (event) => reject((event as CustomEvent<Error>).detail));
  });
  return {
    play: () => promise,
    reject: (name) => {
      bus.dispatchEvent(new CustomEvent('settle', { detail: Object.assign(new Error(name), { name }) }));
    },
  };
}
