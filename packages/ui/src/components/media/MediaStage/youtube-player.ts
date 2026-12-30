import { guardPlayer, type PlayerGuardOptions, type PlayerPlace } from './player-guard';
import { pageSight } from './screen-sight';
import { loadYouTubeApi, type YouTubeFramePlayer } from './youtube-api';

/** The player inside an element of this page. */
function inElement(host: HTMLElement): PlayerPlace {
  return {
    sight: pageSight,
    origin: () => window.location.origin,
    load: async () => {
      const api = await loadYouTubeApi();
      return (setup, events) => {
        // The API replaces the element it is given with an iframe, so it gets a fresh one inside `host`.
        const target = host.ownerDocument.createElement('div');
        host.appendChild(target);
        return new api.Player(target, { ...setup, events });
      };
    },
    quiet: (player) => {
      const frame = (player as YouTubeFramePlayer).getIframe();
      frame.tabIndex = -1;
      frame.setAttribute('aria-hidden', 'true');
    },
    clear: () => {
      while (host.firstChild !== null) host.removeChild(host.firstChild);
    },
  };
}

/** `guardPlayer` in this page. `host` must be an empty element React does not manage; the guard empties it on release. */
export function guardYouTube(host: HTMLElement, videoId: string, options: PlayerGuardOptions): () => void {
  return guardPlayer(inElement(host), videoId, options);
}
