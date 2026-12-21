import type { MediaFailReason } from './types';

/**
 * The part of an `HTMLVideoElement` the guard touches. A narrow shape, so a test
 * can hand it a real jsdom element with `play`, `pause` and `load` stubbed, and
 * so the guard names exactly what it needs from the engine.
 */
export type GuardedVideo = Pick<
  HTMLVideoElement,
  | 'addEventListener'
  | 'removeEventListener'
  | 'setAttribute'
  | 'removeAttribute'
  | 'play'
  | 'pause'
  | 'load'
  | 'currentTime'
  | 'muted'
  | 'loop'
  | 'playsInline'
>;

export interface VideoGuardOptions {
  /** Milliseconds without `timeupdate` progress before the source is a stall. */
  stallMs: number;
  /** Called at most once, after the element has been released. */
  onFail: (reason: MediaFailReason) => void;
}

export interface VideoGuard {
  /**
   * Stops watching, stops the video and clears its `src`, without calling
   * `onFail`. Safe to call twice, and after a failure (then it does nothing).
   */
  release: () => void;
}

/** What a rejected `play()` carries when something interrupted it, not refused it. */
function isInterruption(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { name?: unknown }).name === 'AbortError';
}

/**
 * Takes the element off its source: pause, drop the attribute (never `src = ''`,
 * which some engines answer with an `error` event for the empty URL) and `load()`
 * so the engine lets go of the stream and its decoder.
 */
function releaseElement(video: GuardedVideo): void {
  video.pause();
  video.removeAttribute('src');
  video.load();
}

/**
 * Plays `src` muted, inline and looping on `video`, and reports the first sign
 * that it will not.
 *
 * ONE SOURCE, ONE GUARD, ONE VERDICT. The three signals (the element's `error`,
 * the stall timer, a refused `play()`) race, and whichever lands first wins: it
 * releases the element, then calls `onFail` once. Every later signal finds the
 * guard done and is dropped. That is also why a second guard for the same element
 * (a new source, a remount) starts with a clean slate: the verdict belongs to the
 * guard, not to the element.
 *
 * RELEASE IS NOT A FAILURE. Clearing the source fires `emptied`, and an `play()`
 * still pending rejects with an `AbortError`; the listeners are gone before the
 * first and the rejection is ignored for the second, so a host that unmounts a
 * slide never hears about it.
 */
export function guardVideo(video: GuardedVideo, src: string, options: VideoGuardOptions): VideoGuard {
  let done = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastTime = 0;

  const disarm = (): void => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    video.removeEventListener('error', onError);
    video.removeEventListener('timeupdate', onProgress);
  };

  const finish = (reason: MediaFailReason | null): void => {
    if (done) return;
    done = true;
    disarm();
    releaseElement(video);
    if (reason !== null) options.onFail(reason);
  };

  const arm = (): void => {
    if (timer !== undefined) clearTimeout(timer);
    timer = setTimeout(() => finish('stall'), options.stallMs);
  };

  function onError(): void {
    finish('error');
  }

  function onProgress(): void {
    if (video.currentTime === lastTime) return;
    lastTime = video.currentTime;
    arm();
  }

  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.addEventListener('error', onError);
  video.addEventListener('timeupdate', onProgress);
  video.setAttribute('src', src);
  lastTime = video.currentTime;
  arm();

  const started = video.play() as Promise<void> | undefined;
  if (started !== undefined && typeof started.catch === 'function') {
    started.catch((error: unknown) => {
      if (done || isInterruption(error)) return;
      finish('play-rejected');
    });
  }

  return { release: () => finish(null) };
}
