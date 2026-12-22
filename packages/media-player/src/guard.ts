import { createStallTimer } from './stall-timer';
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
  | 'paused'
  | 'error'
  | 'muted'
  | 'loop'
  | 'playsInline'
>;

export interface VideoGuardOptions {
  /**
   * Milliseconds without `timeupdate` progress before the source is a stall, or a
   * function read each time the timer is armed (so a host can change it without
   * restarting playback). See `normalizeStallMs` for the range.
   */
  stallMs: number | (() => number);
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

function isUnsupportedSource(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { name?: unknown }).name === 'NotSupportedError';
}

/** `play()`, and what its rejection means: an interruption is nothing, the rest ends the attempt. */
function startPlay(video: GuardedVideo, isDone: () => boolean, finish: (reason: MediaFailReason) => void): void {
  const started = video.play() as Promise<void> | undefined;
  if (started === undefined || typeof started.catch !== 'function') return;
  started.catch((error: unknown) => {
    if (isDone() || isInterruption(error)) return;
    // `NotSupportedError` is the engine saying the SOURCE is bad (a missing or
    // undecodable file): the same fact as the `error` event, which lands in the
    // same task either side of it. One reason, whichever comes first.
    finish(isUnsupportedSource(error) ? 'error' : 'play-rejected');
  });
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
  let lastTime = 0;

  const finish = (reason: MediaFailReason | null): void => {
    if (done) return;
    done = true;
    stall.dispose();
    video.removeEventListener('error', onError);
    video.removeEventListener('timeupdate', onProgress);
    video.removeEventListener('seeked', onLoop);
    releaseElement(video);
    if (reason !== null) options.onFail(reason);
  };

  const stall = createStallTimer(
    options.stallMs,
    () => finish('stall'),
    () => {
      lastTime = video.currentTime;
      if (video.paused) startPlay(video, () => done, finish);
    },
  );

  /**
   * Only an error the element OWNS is the source's: Chromium 90 also fires `error`
   * on the `<video>` when its POSTER fails to load, with `video.error === null`,
   * and a good video must not be dropped for a bad still.
   */
  function onError(): void {
    if (video.error === null) return;
    finish('error');
  }

  /**
   * A loop wrap is a seek, and it is progress: a clip shorter than the
   * `timeupdate` cadence (about 250 ms), or a single frame, shows the SAME
   * `currentTime` at every `timeupdate` (measured on Chromium 158) and would read as a stall.
   */
  function onLoop(): void {
    lastTime = video.currentTime;
    stall.arm();
  }

  function onProgress(): void {
    if (video.currentTime === lastTime) return;
    onLoop();
  }

  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.addEventListener('error', onError);
  video.addEventListener('timeupdate', onProgress);
  video.addEventListener('seeked', onLoop);
  lastTime = video.currentTime;
  if (src === '') {
    // An empty `src` gives no signal in every engine: it is a failed source.
    finish('error');
    return { release: () => finish(null) };
  }
  video.setAttribute('src', src);
  stall.arm();
  startPlay(video, () => done, finish);

  return { release: () => finish(null) };
}
