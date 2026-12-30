/**
 * YouTube addresses: the one parser a host runs a pasted link through, and the
 * two facts the slot derives from an id (is it one, and where is its still).
 * Framework-free, no DOM access.
 */

/** YouTube's id: 11 characters of a URL-safe alphabet. */
const ID = /^[A-Za-z0-9_-]{11}$/;
/**
 * Path words of `/embed/` that are 11 characters, so they fit the id's shape, and are no video:
 * an embedded playlist (`videoseries?list=`) and a channel's current live (`live_stream?channel=`).
 * A real id's last character is one of 16 (64 bits in base64url), and `m` is not among them.
 */
const RESERVED_EMBED = new Set(['videoseries', 'live_stream']);
const HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com']);
const PATH_ID = /^\/(?:shorts|embed|live)\/([^/?#]+)\/?$/;

/** Whether `value` is the shape of a YouTube video id. */
export function isYouTubeVideoId(value: string): boolean {
  return ID.test(value) && !RESERVED_EMBED.has(value);
}

/** The address as a plain https URL (no credentials, no port), or null. */
function plainHttps(address: string): URL | null {
  let url: URL;
  try {
    url = new URL(address.trim());
  } catch {
    return null;
  }
  const plain = url.protocol === 'https:' && url.username === '' && url.password === '' && url.port === '';
  return plain ? url : null;
}

/** The id the link's host and path carry, before it is checked. */
function candidateId(url: URL): string | null {
  const host = url.hostname.toLowerCase();
  if (host === 'youtu.be') return /^\/([^/?#]+)\/?$/.exec(url.pathname)?.[1] ?? null;
  if (!HOSTS.has(host)) return null;
  return url.pathname === '/watch' ? url.searchParams.get('v') : (PATH_ID.exec(url.pathname)?.[1] ?? null);
}

/**
 * The 11-character video id of a YouTube link, or `null` when the address is not
 * one. Accepted, over https only: `youtube.com/watch?v=<id>`, `/shorts/<id>`,
 * `/embed/<id>` and `/live/<id>` (`www.` and `m.` included) and `youtu.be/<id>`.
 * Refused: a playlist with no video (`/playlist?list=`), any other host (a
 * lookalike such as `youtube.com.evil.test` included), an address carrying
 * credentials or a port, plain http, a bare `youtu.be/...` with no scheme, and
 * an embedded playlist (`/embed/videoseries`), a channel's live (`/embed/live_stream`), and an id that is not 11 characters of `A-Z a-z 0-9 _ -`.
 */
export function parseYouTubeUrl(input: string): string | null {
  if (typeof input !== 'string') return null;
  const url = plainHttps(input);
  const id = url === null ? null : candidateId(url);
  return id !== null && isYouTubeVideoId(id) ? id : null;
}

/**
 * YouTube's still of a video in the video's OWN shape (720x1280 for a vertical one),
 * so its size tells the shape. YouTube does not document the address: a video may have
 * none, and then `youtubeThumbnailUrl` is what there is.
 */
export function youtubeShapedStillUrl(id: string): string {
  return `https://i.ytimg.com/vi/${id}/oar2.jpg`;
}

/**
 * YouTube's 16:9 still of a video (320x180, no black bars baked in, which the
 * 4:3 `hqdefault` has). Every video has it.
 */
export function youtubeThumbnailUrl(id: string): string {
  return `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
}
