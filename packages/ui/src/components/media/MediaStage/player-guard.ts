import type { StageFailReason } from './MediaStage.base';
import { createStallClock, type ScreenSight } from './stall-clock';

/**
 * `VideoEmbed` has the same two. They are written here again, not imported: a chunk
 * both use is small enough for an app's bundler to fold into its entry, and then a page
 * with no player downloads it. `__tests__/youtube-player.test.ts` keeps them equal.
 */
export const PLAYER_ORIGIN = 'https://www.youtube-nocookie.com';
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
export const isVideoId = (videoId: string): boolean => VIDEO_ID.test(videoId);

/** `onStateChange`'s `data`. */
export const PLAYER_STATE = { unstarted: -1, ended: 0, playing: 1, paused: 2, buffering: 3, cued: 5 } as const;

/** The slice of `YT.Player` the guard drives: the real one on the web, a stand-in for the one in the web view's page on a device. */
export interface YouTubePlayer {
  destroy: () => void;
  mute: () => void;
  /** Undocumented but long-stable: unloads a player module (`captions`, `cc`). Optional: a stub may lack it. */
  unloadModule?: (name: string) => void;
  playVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  getCurrentTime: () => number;
  /** Seconds, 0 until the player knows it. A live stream reports a real one that does not follow the playhead. Optional: a stub may lack it. */
  getDuration?: () => number;
  getPlayerState: () => number;
}

export interface YouTubePlayerEvent {
  target: YouTubePlayer;
  data: number;
}

export interface YouTubePlayerEvents {
  onReady: (event: YouTubePlayerEvent) => void;
  onStateChange: (event: YouTubePlayerEvent) => void;
  onError: (event: YouTubePlayerEvent) => void;
}

/** What the player is built with, besides its events. Plain data, so it can cross into a web view. */
export interface YouTubePlayerSetup {
  videoId: string;
  host: string;
  width: string;
  height: string;
  playerVars: Record<string, string | number>;
}

/** Where the player lives: the one part of an attempt that is the platform's. */
export interface PlayerPlace {
  sight: ScreenSight;
  /** The origin of the page the player is in, which it answers to. */
  origin: () => string;
  /** Gets the provider's API. Resolves with what builds the player, or rejects when it cannot be reached. */
  load: () => Promise<(setup: YouTubePlayerSetup, events: YouTubePlayerEvents) => YouTubePlayer>;
  /** Takes the player out of the tab order and the accessibility tree. */
  quiet: (player: YouTubePlayer) => void;
  /** Removes whatever the API left behind. */
  clear: () => void;
}

export interface PlayerGuardOptions {
  /** Milliseconds without progress before the video is a stall (or offline, before the player is ready). A function is read each time the timer is armed. */
  stallMs: number | (() => number);
  /** Called at most once, after the player has been destroyed. */
  onFail: (reason: StageFailReason) => void;
  /** Called when the video starts or stops showing clean frames, so a poster can be swapped for the player. */
  onPlaying?: (playing: boolean) => void;
}

/**
 * Path words of `/embed/` that fit an id's shape and are no video: an embedded
 * playlist and a channel's current live.
 */
const RESERVED = new Set(['videoseries', 'live_stream']);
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
function reasonOfCode(code: number): StageFailReason {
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
function playerVars(videoId: string, origin: string): Record<string, string | number> {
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
    origin,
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
function prepare(target: YouTubePlayer, quiet: PlayerPlace['quiet']): void {
  target.mute();
  silenceCaptions(target);
  quiet(target);
  target.playVideo();
}

const setupOf = (videoId: string, origin: string): YouTubePlayerSetup => ({
  videoId,
  // The privacy-enhanced domain: it sets no cookie until the viewer plays.
  host: PLAYER_ORIGIN,
  width: '100%',
  height: '100%',
  playerVars: playerVars(videoId, origin),
});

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
 * Plays a YouTube video muted and looping in `place`, and reports the first
 * sign that it will not. The same contract as `guardVideo`: ONE ID, ONE GUARD,
 * ONE VERDICT. The player's error codes, the API not loading and the stall timer
 * race; the first releases the player, then calls `onFail` once, and every later
 * signal finds the guard done and is dropped. The release it returns is silent and
 * also covers a player still loading: when the API arrives afterwards, nothing is
 * created.
 */
export function guardPlayer(place: PlayerPlace, videoId: string, options: PlayerGuardOptions): () => void {
  let done = false;
  let ready = false;
  let player: YouTubePlayer | null = null;
  const view = createReveal(options.onPlaying, () => done);
  const hooks = { onProgress: () => stall.arm(), onEarly: (up: boolean) => view.setPlaying(!up), onWrap: () => view.setPlaying(true) };
  const playhead = createPlayhead(hooks, () => player);

  const finish = (reason: StageFailReason | null): void => {
    if (done) return;
    done = true;
    stall.dispose();
    playhead.stop();
    view.dispose();
    const current = player;
    player = null;
    if (current !== null) attempt(() => current.destroy());
    // Whatever the API left (destroy is not there before the player is ready): no frame, no sound.
    place.clear();
    if (reason !== null) options.onFail(reason);
  };

  const stall = createStallClock(
    place.sight,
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
    attempt(() => prepare(target, place.quiet));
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

  if (!isVideoId(videoId) || RESERVED.has(videoId)) {
    // A malformed id gives no signal in some engines and an error 2 in others: it is the same fact, so it is reported at once.
    finish('invalid');
    return () => undefined;
  }
  stall.arm();
  place.load().then(
    (build) => {
      if (done) return;
      try {
        player = build(setupOf(videoId, place.origin()), { onReady, onStateChange, onError });
      } catch {
        finish('error');
      }
    },
    () => finish('offline'),
  );

  return () => finish(null);
}
