import type { VideoGuard } from './guard';
import { createStallTimer } from './stall-timer';
import type { MediaFailReason } from './types';
import { loadYouTubeApi, PLAYER_STATE } from './youtube-api';
import type { YouTubeApi, YouTubePlayer, YouTubePlayerEvent, YouTubePlayerOptions } from './youtube-api';
import { isYouTubeVideoId } from './youtube-url';

interface YouTubeGuardOptions {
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
/** The poster goes up this long before the last frame: more than one playhead read, so the black frame and spinner at the wrap are never seen. */
const END_LEAD_S = 1;
/** A poster raised for a wrap that has not come this long after it went up comes down again: a live stream has a duration and no wrap. */
const WRAP_GRACE_MS = 5000;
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
 * What the slot shows is not what the player says: the two differ for OVERLAY_SETTLE_MS after every start,
 * the first and each pass of the loop (YouTube draws its title bar and a pause button for 3 to 4 s each time).
 */
function createReveal(onPlaying: ((playing: boolean) => void) | undefined, isDone: () => boolean) {
  let playing = false;
  let revealed = false;
  let settleTimer: ReturnType<typeof setTimeout> | undefined;

  const reveal = (next: boolean): void => {
    if (isDone() || revealed === next) return;
    revealed = next;
    onPlaying?.(next);
  };

  return {
    setPlaying(next: boolean): void {
      if (isDone() || playing === next) return;
      playing = next;
      clearTimeout(settleTimer);
      if (!next) reveal(false);
      else settleTimer = setTimeout(() => reveal(true), OVERLAY_SETTLE_MS);
    },
    dispose(): void {
      clearTimeout(settleTimer);
    },
  };
}

/** One more pass from the start, so the loop never shows YouTube's end screen. */
function restart(target: YouTubePlayer): void {
  target.seekTo(0, true);
  target.playVideo();
}

/**
 * Captions are the viewer's own setting, not the video's: off, whatever `cc_load_policy` meant to this browser.
 * The player loads the module again when a muted video starts, on every pass, so this runs at every start.
 */
function silenceCaptions(target: YouTubePlayer): void {
  target.unloadModule?.('captions');
  target.unloadModule?.('cc');
}

/** Mutes, turns the captions off, takes the frame out of the tab order and starts the video. */
function prepareFrame(target: YouTubePlayer): void {
  target.mute();
  silenceCaptions(target);
  const frame = target.getIframe();
  // The slot takes no focus: out of the tab order and out of the accessibility tree.
  frame.tabIndex = -1;
  frame.setAttribute('aria-hidden', 'true');
  target.playVideo();
}

/** The API replaces the element it is given with an iframe, so it gets a fresh one inside `host`. */
function mountPlayer(api: YouTubeApi, host: HTMLElement, videoId: string, events: YouTubePlayerOptions['events']): YouTubePlayer {
  const target = host.ownerDocument.createElement('div');
  host.appendChild(target);
  return new api.Player(target, {
    videoId,
    host: PLAYER_HOST,
    width: '100%',
    height: '100%',
    playerVars: playerVars(videoId),
    events,
  });
}

interface PlayheadHooks {
  onProgress: () => void;
  /** The poster goes up (`true`) before a wrap, or comes down (`false`) because no wrap is coming. */
  onEarly: (up: boolean) => void;
  onWrap: () => void;
}

/** Where the playhead is against a duration: in its last second, clearly past it (no end to wait for), or elsewhere (a duration of 0 is unknown). */
function endOf(time: number, duration: number): 'near' | 'past' | 'far' {
  if (!(duration > 0) || time < duration - END_LEAD_S) return 'far';
  return time > duration + END_LEAD_S ? 'past' : 'near';
}

/**
 * The poster for the wrap, raised in the last second of a pass. It always comes down again: a wrap
 * (the playhead going back) or the end of its grace both end it, so no state where the playhead
 * keeps moving can leave the video hidden. After the grace it stays down until the next wrap.
 * A live stream reports a fixed duration the playhead passes, a DVR window or late metadata grows it:
 * none of them has a wrap.
 */
function createEarlyPoster(onEarly: (up: boolean) => void) {
  let phase: 'idle' | 'up' | 'gave-up' = 'idle';
  let upAt = 0;
  const comeDown = (playing: boolean, next: typeof phase): void => {
    phase = next;
    if (playing) onEarly(false);
  };
  return {
    /** One playhead read; `playing` is whether the player says it plays. */
    read(time: number, duration: number, playing: boolean, now: number): void {
      const where = endOf(time, duration);
      if (phase === 'idle' && where === 'near') {
        phase = 'up';
        upAt = now;
        onEarly(true);
      } else if (phase === 'up' && where !== 'near') comeDown(playing, 'idle');
      else if (phase === 'up' && now - upAt >= WRAP_GRACE_MS) comeDown(playing, 'gave-up');
    },
    /** The playhead went back: a new pass, so the next end gets its poster. */
    wrapped(): void {
      phase = 'idle';
    },
  };
}

/** YouTube has no `timeupdate`: the playhead is read on a timer, and each move counts as progress. */
function createPlayhead(hooks: PlayheadHooks, current: () => YouTubePlayer | null) {
  let lastTime = -1;
  let timer: ReturnType<typeof setInterval> | undefined;
  const early = createEarlyPoster(hooks.onEarly);
  return {
    /** Reads the playhead now and counts it as progress. */
    mark(target: YouTubePlayer): void {
      attempt(() => {
        lastTime = target.getCurrentTime();
      });
      hooks.onProgress();
    },
    start(): void {
      timer = setInterval(() => {
        const target = current();
        if (target === null) return;
        attempt(() => {
          const time = target.getCurrentTime();
          const playing = target.getPlayerState() === PLAYER_STATE.playing;
          const wrapped = time < lastTime;
          if (wrapped) early.wrapped();
          // The real player loops with no ENDED and the poster must be up before its black frame and spinner: so it goes up just before the end.
          attempt(() => early.read(time, target.getDuration?.() ?? 0, playing, Date.now()));
          if (time === lastTime) return;
          // A playhead that jumped back while playing is a loop that sent no state the guard heard.
          if (wrapped && playing) hooks.onWrap();
          lastTime = time;
          hooks.onProgress();
        });
      }, PROGRESS_MS);
    },
    stop(): void {
      clearInterval(timer);
    },
  };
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
  let player: YouTubePlayer | null = null;
  const view = createReveal(options.onPlaying, () => done);
  const hooks = { onProgress: () => stall.arm(), onEarly: (up: boolean) => view.setPlaying(!up), onWrap: () => view.setPlaying(true) };
  const playhead = createPlayhead(hooks, () => player);

  const finish = (reason: MediaFailReason | null): void => {
    if (done) return;
    done = true;
    stall.dispose();
    playhead.stop();
    view.dispose();
    const current = player;
    player = null;
    if (current !== null) attempt(() => current.destroy());
    // Whatever the API left (destroy is not there before the player is ready): no iframe, no sound.
    while (host.firstChild !== null) host.removeChild(host.firstChild);
    if (reason !== null) options.onFail(reason);
  };

  const stall = createStallTimer(
    options.stallMs,
    // Before the player is ready nothing reached YouTube: that is being offline. After, it is a video that does not move.
    () => finish(ready ? 'stall' : 'offline'),
    () => {
      if (player !== null && ready) attempt(() => player?.playVideo());
    },
  );

  const onReady = (event: YouTubePlayerEvent): void => {
    if (done) return;
    ready = true;
    const target = event.target;
    attempt(() => prepareFrame(target));
    playhead.mark(target);
    playhead.start();
  };

  const onStateChange = (event: YouTubePlayerEvent): void => {
    if (done) return;
    const target = event.target;
    if (event.data === PLAYER_STATE.playing) {
      attempt(() => silenceCaptions(target));
      view.setPlaying(true);
      playhead.mark(target);
      return;
    }
    if (event.data === PLAYER_STATE.buffering) return;
    // Anything else (the end of a pass, a pause, a cue) hides the player at once, so its end screen never shows.
    view.setPlaying(false);
    if (event.data === PLAYER_STATE.ended) {
      attempt(() => restart(target));
    }
  };

  const onError = (event: YouTubePlayerEvent): void => finish(reasonOfCode(event.data));

  if (!isYouTubeVideoId(videoId)) {
    // A malformed id gives no signal in some engines and an error 2 in others: it is the same fact, so it is reported at once.
    finish('invalid');
    return { release: () => finish(null) };
  }
  stall.arm();
  loadYouTubeApi().then(
    (api) => {
      if (done) return;
      try {
        player = mountPlayer(api, host, videoId, { onReady, onStateChange, onError });
      } catch {
        finish('error');
      }
    },
    () => finish('offline'),
  );

  return { release: () => finish(null) };
}
