import type { StageFailReason } from './MediaStage.base';
import { pageSight } from './screen-sight';
import { createStallClock } from './stall-clock';
import { refusalOf } from './video-refusal';

const nameOf = (error: unknown): unknown =>
  typeof error === 'object' && error !== null ? (error as { name?: unknown }).name : undefined;

/**
 * Takes the element off its source: pause, drop the attribute (never `src = ''`,
 * which some engines answer with an `error` event for the empty URL) and `load()`
 * so the engine lets go of the stream and its decoder.
 */
function releaseElement(video: HTMLVideoElement): void {
  video.pause();
  video.removeAttribute('src');
  video.load();
}

/**
 * Plays `src` on `video`, and reports the first sign that it will not: the
 * element's `error`, the stall clock or a refused `play()`. The first releases the
 * element, then calls `onFail` once; later ones are dropped. Returns a silent
 * release, safe to call twice.
 *
 * `@12-apps/media-player` exports the same rules for a host with its own element.
 */
export function guardVideo(
  video: HTMLVideoElement,
  src: string,
  options: { stallMs: () => number; onFail: (reason: StageFailReason) => void },
): () => void {
  let done = false;
  let lastTime = 0;

  const finish = (reason: StageFailReason | null): void => {
    if (done) return;
    done = true;
    stall.dispose();
    video.removeEventListener('error', onError);
    video.removeEventListener('timeupdate', onProgress);
    video.removeEventListener('seeked', onLoop);
    releaseElement(video);
    if (reason !== null) options.onFail(reason);
  };

  const start = (): void => {
    const started = video.play() as Promise<void> | undefined;
    started?.catch((error: unknown) => {
      const reason = refusalOf(nameOf(error));
      if (reason !== null) finish(reason);
    });
  };

  const stall = createStallClock(
    pageSight,
    options.stallMs,
    () => finish('stall'),
    () => {
      lastTime = video.currentTime;
      if (video.paused) start();
    },
  );

  /**
   * Only an error the element OWNS is the source's: Chromium 90 also fires `error`
   * on the `<video>` when its POSTER fails to load, with `video.error === null`.
   */
  function onError(): void {
    if (video.error !== null) finish('error');
  }

  /**
   * A loop wrap is a seek, and it is progress: a clip shorter than the
   * `timeupdate` cadence (about 250 ms), or a single frame, shows the SAME
   * `currentTime` at every `timeupdate` (measured on Chromium 158).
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
    return () => undefined;
  }
  video.setAttribute('src', src);
  stall.arm();
  start();
  return () => finish(null);
}
