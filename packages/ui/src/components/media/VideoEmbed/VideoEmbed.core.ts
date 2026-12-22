import type { VideoEmbedBaseProps, VideoFailReason } from './VideoEmbed.base';
import { VIDEO_ASK_MS, VIDEO_SILENCE_MS } from './VideoEmbed.metrics';

/** The privacy-enhanced address: the only origin a player loads from, and the only one heard. */
export const PLAYER_ORIGIN = 'https://www.youtube-nocookie.com';

export function isVideoId(videoId: string): boolean {
  return /^[A-Za-z0-9_-]{11}$/.test(videoId);
}

type Address = Pick<VideoEmbedBaseProps, 'videoId' | 'autoPlay' | 'captionLanguage'>;

/** The player's address. `origin` is the page that embeds it, which the player answers to. */
export function playerUrl({ videoId, autoPlay = false, captionLanguage }: Address, origin?: string): string {
  // Joined by hand: React Native's own `URLSearchParams` is partial on some versions.
  const query = ['enablejsapi=1', 'playsinline=1', 'rel=0'];
  if (autoPlay) query.push('autoplay=1');
  if (captionLanguage) query.push('cc_load_policy=1', `cc_lang_pref=${encodeURIComponent(captionLanguage)}`);
  if (origin) query.push(`origin=${encodeURIComponent(origin)}`);
  return `${PLAYER_ORIGIN}/embed/${videoId}?${query.join('&')}`;
}

const REASONS: Readonly<Record<number, VideoFailReason>> = {
  2: 'invalid',
  100: 'unavailable',
  101: 'embed-blocked',
  150: 'embed-blocked',
};

/** What one message of the player says, or `null` when it is not one of its messages. */
function readMessage(data: unknown): { event: unknown; info?: unknown } | null {
  if (typeof data !== 'string') return null;
  try {
    const message: unknown = JSON.parse(data);
    return typeof message === 'object' && message !== null && 'event' in message ? message : null;
  } catch {
    return null;
  }
}

export interface PlayerWatch {
  /** Hand over one message. The caller has already checked who sent it. */
  hear: (data: unknown) => void;
  /** End the attempt now, for a failure the renderer sees by itself. */
  fail: (reason: VideoFailReason) => void;
  /** Stop asking and hearing, with no callback. */
  stop: () => void;
}

/**
 * One attempt to play. The player speaks only once it is asked to, and may not
 * be there to hear the first asks, so it is asked until it answers; silence for
 * `VIDEO_SILENCE_MS` is `offline`.
 */
export function watchPlayer(options: {
  say: (message: string) => void;
  onReady: () => void;
  onError: (reason: VideoFailReason) => void;
}): PlayerWatch {
  let answered = false;
  let over = false;
  const ask = (): void => {
    options.say(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }));
    options.say(JSON.stringify({ event: 'command', func: 'addEventListener', args: ['onError'], id: 1, channel: 'widget' }));
  };
  const asking = setInterval(ask, VIDEO_ASK_MS);
  const silence = setTimeout(() => fail('offline'), VIDEO_SILENCE_MS);

  function stop(): void {
    over = true;
    clearInterval(asking);
    clearTimeout(silence);
  }

  function fail(reason: VideoFailReason): void {
    if (over) return;
    stop();
    options.onError(reason);
  }

  function hear(data: unknown): void {
    if (over) return;
    const message = readMessage(data);
    if (message === null) return;
    if (message.event === 'onError') {
      fail(REASONS[Number(message.info)] ?? 'error');
      return;
    }
    if (answered) return;
    answered = true;
    clearInterval(asking);
    clearTimeout(silence);
    ask();
    options.onReady();
  }

  return { hear, fail, stop };
}
