import type { VideoGuard } from './guard';
import { createStallTimer } from './stall-timer';
import type { MediaFailReason } from './types';
import { loadYouTubeApi, PLAYER_STATE } from './youtube-api';
import type { YouTubePlayer, YouTubePlayerEvent } from './youtube-api';
import { isYouTubeVideoId } from './youtube-url';

export interface YouTubeGuardOptions {
  /** Milliseconds without progress before the video is a stall (or offline, before the player is ready). A function is read each time the timer is armed. */
  stallMs: number | (() => number);
  /** Called at most once, after the player has been destroyed. */
  onFail: (reason: MediaFailReason) => void;
  /** Called when the video starts or stops showing frames, so the slot can swap its poster for the player. */
  onPlaying?: (playing: boolean) => void;
}

/** The player's host, as the privacy-enhanced domain: it sets no cookie until the viewer plays. */
const PLAYER_HOST = 'https://www.youtube-nocookie.com';
/** How often the playhead is read: YouTube has no `timeupdate`. */
const PROGRESS_MS = 500;
/**
 * After a start the player draws its own title bar, channel, "more videos" and
 * share buttons over the picture, even with `controls: 0`, and takes them away by
 * itself. Measured on a real video (Chromium, 2026-12): they stayed for 3 to 4 s
 * after the first PLAYING state. The poster stays over the player for this long
 * after each start, so the viewer never sees them.
 */
const OVERLAY_SETTLE_MS = 4500;

/** `onError`'s codes: 2 invalid id, 5 HTML5 player error, 100 removed or private, 101 and 150 embedding not allowed. */
function reasonOfCode(code: number): MediaFailReason {
  if (code === 2) return 'invalid';
  if (code === 100) return 'unavailable';
  if (code === 101 || code === 150) return 'embed-blocked';
  return 'error';
}

/**
 * What the embed gets: muted, no controls, no keyboard, no fullscreen button, no
 * annotations, no captions, no related videos from other channels, inline on a
 * phone, and a one-video playlist so the loop restarts without the end screen.
 */
function playerVars(videoId: string): Record<string, string | number> {
  return {
    autoplay: 1,
    mute: 1,
    controls: 0,
    disablekb: 1,
    fs: 0,
    iv_load_policy: 3,
    cc_load_policy: 0,
    rel: 0,
    modestbranding: 1,
    playsinline: 1,
    loop: 1,
    playlist: videoId,
    enablejsapi: 1,
    origin: window.location.origin,
  };
}

/** A player method may throw once its iframe is gone; nothing that happens then is news. */
function attempt(action: () => void): void {
  try {
    action();
  } catch {
    // The player is gone or not ready: its next signal (or the stall timer) decides.
  }
}

/**
 * Plays a YouTube video muted and looping inside `host`, and reports the first
 * sign that it will not. The same contract as `guardVideo`: ONE ID, ONE GUARD,
 * ONE VERDICT. The player's error codes, the API not loading and the stall timer
 * race; the first releases the player, then calls `onFail` once, and every later
 * signal finds the guard done and is dropped. `release` is silent and also covers
 * a player still loading: when the API arrives afterwards, nothing is created.
 *
 * `host` must be an empty element React does not manage (the API replaces the
 * element it is given with an iframe); the guard empties it on release.
 */
export function guardYouTube(host: HTMLElement, videoId: string, options: YouTubeGuardOptions): VideoGuard {
  let done = false;
  let ready = false;
  let playing = false;
  let player: YouTubePlayer | null = null;
  let lastTime = -1;
  let progressTimer: ReturnType<typeof setInterval> | undefined;

  // `playing` is what the player says; `revealed` is what the slot shows. They differ for OVERLAY_SETTLE_MS after each start.
  let revealed = false;
  // A pass that ended and restarted: the title bar only comes with the first start.
  let looped = false;
  let settleTimer: ReturnType<typeof setTimeout> | undefined;

  const reveal = (next: boolean): void => {
    if (done || revealed === next) return;
    revealed = next;
    options.onPlaying?.(next);
  };

  const setPlaying = (next: boolean): void => {
    if (done || playing === next) return;
    playing = next;
    clearTimeout(settleTimer);
    if (next) {
      if (looped) reveal(true);
      else settleTimer = setTimeout(() => reveal(true), OVERLAY_SETTLE_MS);
    }
    else reveal(false);
  };

  const finish = (reason: MediaFailReason | null): void => {
    if (done) return;
    done = true;
    stall.dispose();
    clearInterval(progressTimer);
    clearTimeout(settleTimer);
    const current = player;
    player = null;
    if (current !== null) attempt(() => current.destroy());
    // Whatever the API left (destroy is not there before the player is ready): no iframe, no sound.
    while (host.firstChild !== null) host.removeChild(host.firstChild);
    if (reason !== null) options.onFail(reason);
  };

  const progress = (target: YouTubePlayer): void => {
    attempt(() => {
      lastTime = target.getCurrentTime();
    });
    stall.arm();
  };

  const stall = createStallTimer(
    options.stallMs,
    // Before the player is ready nothing reached YouTube: that is being offline. After, it is a video that does not move.
    () => finish(ready ? 'stall' : 'offline'),
    () => {
      const current = player;
      if (current !== null && ready) attempt(() => current.playVideo());
    },
  );

  const onReady = (event: YouTubePlayerEvent): void => {
    if (done) return;
    ready = true;
    const target = event.target;
    attempt(() => {
      target.mute();
      // Captions are the viewer's own setting, not the video's: off, whatever `cc_load_policy` meant to this browser.
      target.unloadModule?.('captions');
      target.unloadModule?.('cc');
      const frame = target.getIframe();
      // The slot takes no focus: out of the tab order and out of the accessibility tree.
      frame.tabIndex = -1;
      frame.setAttribute('aria-hidden', 'true');
      target.playVideo();
    });
    progress(target);
    progressTimer = setInterval(() => {
      const current = player;
      if (current === null) return;
      attempt(() => {
        const time = current.getCurrentTime();
        if (time === lastTime) return;
        lastTime = time;
        stall.arm();
      });
    }, PROGRESS_MS);
  };

  const onStateChange = (event: YouTubePlayerEvent): void => {
    if (done) return;
    const target = event.target;
    if (event.data === PLAYER_STATE.playing) {
      setPlaying(true);
      progress(target);
      return;
    }
    if (event.data === PLAYER_STATE.buffering) return;
    // Anything else (the end of a pass, a pause, a cue) hides the player at once, so its end screen never shows.
    setPlaying(false);
    if (event.data === PLAYER_STATE.ended) {
      looped = true;
      attempt(() => {
        target.seekTo(0, true);
        target.playVideo();
      });
    }
  };

  const onError = (event: YouTubePlayerEvent): void => {
    if (done) return;
    finish(reasonOfCode(event.data));
  };

  if (!isYouTubeVideoId(videoId)) {
    // A malformed id gives no signal in some engines and an error 2 in others: it is the same fact, so it is reported at once.
    finish('invalid');
    return { release: () => finish(null) };
  }
  stall.arm();
  loadYouTubeApi().then(
    (api) => {
      if (done) return;
      const target = host.ownerDocument.createElement('div');
      host.appendChild(target);
      try {
        player = new api.Player(target, {
          videoId,
          host: PLAYER_HOST,
          width: '100%',
          height: '100%',
          playerVars: playerVars(videoId),
          events: { onReady, onStateChange, onError },
        });
      } catch {
        finish('error');
      }
    },
    () => finish('offline'),
  );

  return { release: () => finish(null) };
}
