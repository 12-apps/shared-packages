import type { StageFit } from './MediaStage.base';
import type { YouTubePlayer, YouTubePlayerSetup } from './player-guard';

/**
 * The two pages the native web views draw, and what crosses the bridge.
 *
 * A device has no `<video>` and no IFrame API of its own, so each lives in a page.
 * The page only plays and tells; every rule (the stall clock, the poster's timing,
 * the one verdict) stays in the app, in the code the web runs.
 */

/** A value as a literal inside a page's `<script>`: nothing in it can close the tag or the string. */
const literal = (value: unknown): string =>
  JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

/** A call of one of the page's functions. A call made before the page exists is dropped. */
export const callScript = (name: string, ...args: readonly unknown[]): string =>
  `window.${name} && window.${name}(${args.map(literal).join(',')}); true;`;

const page = (body: string): string => `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:transparent}video,iframe{display:block;width:100%;height:100%;border:0}</style></head>
<body>${body}</body></html>`;

const TELL = 'var tell = function (message) { window.ReactNativeWebView.postMessage(JSON.stringify(message)); };';

/** What changes on a video without starting it again. */
export interface VideoLook {
  fit: StageFit;
  poster: string | null;
}

export type VideoWord = { type: 'progress' } | { type: 'error' } | { type: 'refused'; name: string };

export const VIDEO_WORDS: readonly VideoWord['type'][] = ['progress', 'error', 'refused'];

export function videoPage(src: string, look: VideoLook): string {
  return page(`<video muted loop playsinline preload="auto" disablepictureinpicture></video>
<script>
${TELL}
var video = document.querySelector('video');
var last = 0;
window.dress = function (look) {
  video.style.objectFit = look.fit;
  if (look.poster === null) video.removeAttribute('poster');
  else if (video.getAttribute('poster') !== look.poster) video.setAttribute('poster', look.poster);
};
window.start = function () {
  var started = video.play();
  if (started && started.catch) started.catch(function (error) { tell({ type: 'refused', name: String(error && error.name) }); });
};
window.release = function () { video.pause(); video.removeAttribute('src'); video.load(); };
video.muted = true;
video.addEventListener('error', function () { if (video.error !== null) tell({ type: 'error' }); });
video.addEventListener('seeked', function () { last = video.currentTime; tell({ type: 'progress' }); });
video.addEventListener('timeupdate', function () {
  if (video.currentTime === last) return;
  last = video.currentTime;
  tell({ type: 'progress' });
});
window.dress(${literal(look)});
video.setAttribute('src', ${literal(src)});
window.start();
</script>`);
}

/** Where the player is, as the page last read it. */
export interface PlayerReading {
  time: number;
  duration: number;
  state: number;
}

export type PlayerWord =
  | { type: 'api' }
  | { type: 'offline' }
  | ({ type: 'reading' } & PlayerReading)
  | ({ type: 'ready' | 'state' | 'error'; data: number } & PlayerReading);

export const PLAYER_WORDS: readonly PlayerWord['type'][] = ['api', 'offline', 'reading', 'ready', 'state', 'error'];

/** How often the page reads the playhead: twice per read of the guard's. */
const READ_MS = 250;

export function youtubePage(): string {
  return page(`<div id="player"></div>
<script>
${TELL}
var player;
var ask = function (name) { try { return Number(player[name]()) || 0; } catch (error) { return 0; } };
var reading = function (word) { word.time = ask('getCurrentTime'); word.duration = ask('getDuration'); word.state = ask('getPlayerState'); tell(word); };
window.onYouTubeIframeAPIReady = function () { tell({ type: 'api' }); };
window.build = function (setup) {
  var hear = function (type) { return function (event) { player = event.target; reading({ type: type, data: Number(event.data) || 0 }); }; };
  setup.events = { onReady: hear('ready'), onStateChange: hear('state'), onError: hear('error') };
  player = new window.YT.Player('player', setup);
  setInterval(function () { reading({ type: 'reading' }); }, ${READ_MS});
};
window.command = function (name, args) { try { player[name].apply(player, args); } catch (error) { return; } };
</script>
<script src="https://www.youtube.com/iframe_api" onerror="tell({ type: 'offline' })"></script>`);
}

/** The page's word, or `null` for anything that is not one of `types`. */
export function readWord<T extends { type: string }>(data: string, types: readonly T['type'][]): T | null {
  try {
    const word = JSON.parse(data) as Partial<T> | null;
    return types.some((type) => type === word?.type) ? (word as T) : null;
  } catch {
    return null;
  }
}

export const buildScript = (setup: YouTubePlayerSetup): string => callScript('build', setup);

/** The page's player, driven from the app: it asks by script and answers from the page's last reading. */
export function pagePlayer(run: (script: string) => void, reading: () => PlayerReading): YouTubePlayer {
  const command = (name: string, ...args: readonly unknown[]): void => run(callScript('command', name, args));
  return {
    destroy: () => command('destroy'),
    mute: () => command('mute'),
    unloadModule: (name) => command('unloadModule', name),
    playVideo: () => command('playVideo'),
    seekTo: (seconds, allowSeekAhead) => command('seekTo', seconds, allowSeekAhead),
    getCurrentTime: () => reading().time,
    getDuration: () => reading().duration,
    getPlayerState: () => reading().state,
  };
}
