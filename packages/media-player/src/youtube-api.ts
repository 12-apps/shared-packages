/**
 * The IFrame Player API, loaded once for every slot on the page.
 *
 * Nothing here is YouTube's own typing: it is the slice of `YT` the slot uses, so
 * a test stubs `window.YT` with exactly this shape.
 */

export const API_URL = 'https://www.youtube.com/iframe_api';

/** `onStateChange`'s `data`. */
export const PLAYER_STATE = { unstarted: -1, ended: 0, playing: 1, paused: 2, buffering: 3, cued: 5 } as const;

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
  getIframe: () => HTMLIFrameElement;
}

export interface YouTubePlayerEvent {
  target: YouTubePlayer;
  data: number;
}

export interface YouTubePlayerOptions {
  videoId: string;
  host: string;
  width: string;
  height: string;
  playerVars: Record<string, string | number>;
  events: {
    onReady: (event: YouTubePlayerEvent) => void;
    onStateChange: (event: YouTubePlayerEvent) => void;
    onError: (event: YouTubePlayerEvent) => void;
  };
}

export interface YouTubeApi {
  Player: new (element: HTMLElement, options: YouTubePlayerOptions) => YouTubePlayer;
}

interface YouTubeWindow {
  YT?: Partial<YouTubeApi> & { loading?: number };
  onYouTubeIframeAPIReady?: () => void;
}

/** How often a loaded script is checked for the API when the host's own callback was replaced. */
const CHECK_MS = 250;
/** The longest the script is waited for, so a load that never answers does not leave a timer behind. */
const LOAD_TIMEOUT_MS = 60_000;

const win = (): YouTubeWindow => window as unknown as YouTubeWindow;

function available(): YouTubeApi | null {
  const yt = win().YT;
  return yt !== undefined && typeof yt.Player === 'function' ? (yt as YouTubeApi) : null;
}

/** The host's own `<script>` for the API, when it already asked for it. */
function existingScript(): HTMLScriptElement | null {
  return document.querySelector<HTMLScriptElement>('script[src^="https://www.youtube.com/iframe_api"]');
}

const WIDGET_ID = 'www-widgetapi-script';
const WIDGET_SELECTOR = `script#${WIDGET_ID}`;

/**
 * Forgets a load that died half way, so the next attempt really asks again.
 * `iframe_api` only sets `YT.loading = 1` and adds a second file (`www-widgetapi.js`);
 * when that one fails, `YT.loading` stays 1 and no later `iframe_api` adds it again.
 * Only called once nothing is ready: a ready `YT` is never touched.
 */
function forgetHalfLoad(): void {
  if (available() !== null) return;
  document.querySelectorAll(`script[src^="https://www.youtube.com/iframe_api"], ${WIDGET_SELECTOR}`).forEach((tag) => {
    tag.remove();
  });
  const yt = win().YT;
  if (yt !== undefined && yt.loading) yt.loading = 0;
}

function request(): Promise<YouTubeApi> {
  return new Promise<YouTubeApi>((resolve, reject) => {
    const previous = win().onYouTubeIframeAPIReady;
    let settled = false;
    // The API calls this when it is ready. The host's own callback, if any, still runs first.
    const ours = (): void => {
      try {
        previous?.();
      } finally {
        succeed();
      }
    };
    const checker = setInterval(() => succeed(), CHECK_MS);
    const deadline = setTimeout(() => fail(), LOAD_TIMEOUT_MS);
    // A script's `error` does not bubble: a capture listener on the document hears the loader's second file
    // (added by YouTube's own code, so there is no tag to listen on) and a host's own tag, however fast they fail.
    const onScriptError = (event: Event): void => {
      const tag = event.target;
      if (tag instanceof HTMLScriptElement && (tag.id === WIDGET_ID || tag.src.startsWith(API_URL))) fail();
    };
    document.addEventListener('error', onScriptError, true);
    function settle(): void {
      document.removeEventListener('error', onScriptError, true);
      settled = true;
      clearInterval(checker);
      clearTimeout(deadline);
      // Put the host's callback back only if nobody replaced ours since.
      if (win().onYouTubeIframeAPIReady === ours) win().onYouTubeIframeAPIReady = previous;
    }
    function succeed(): void {
      const api = available();
      if (settled || api === null) return;
      settle();
      resolve(api);
    }
    function fail(): void {
      if (settled) return;
      if (available() !== null) {
        succeed();
        return;
      }
      settle();
      // A failed load leaves nothing behind (tags, `YT.loading`), the host's own dead tag included, so the next attempt asks again.
      forgetHalfLoad();
      reject(new Error('The YouTube IFrame API did not load'));
    }
    win().onYouTubeIframeAPIReady = ours;
    if (existingScript() === null) {
      const script = document.createElement('script');
      script.async = true;
      script.src = API_URL;
      document.head.appendChild(script);
    }
  });
}

let pending: Promise<YouTubeApi> | null = null;

/**
 * The API, once. Every slot on the page shares one request, a host that already
 * has `window.YT` (or its own `<script>` for the API, or its own
 * `onYouTubeIframeAPIReady`) is never overwritten or loaded twice, and a request
 * that failed is forgotten, so the next attempt starts a new one.
 */
export function loadYouTubeApi(): Promise<YouTubeApi> {
  const api = available();
  if (api !== null) return Promise.resolve(api);
  if (pending === null) {
    const current = request();
    const forget = (): void => {
      if (pending === current) pending = null;
    };
    current.then(forget, forget);
    pending = current;
  }
  return pending;
}
