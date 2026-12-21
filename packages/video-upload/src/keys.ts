import { isLegalScope } from '@12-apps/storage';

/**
 * The object keys of a stored video, and which tenant they belong to.
 *
 * A stored video is a directory of two objects sharing one uuid:
 *
 *     <prefix>/<scope>/<uuid>/video.mp4     ← the key on the host's row
 *     <prefix>/<scope>/<uuid>/poster.webp   ← its still frame
 *
 * While it is being converted, the bytes as they arrived sit beside them, under
 * a key {@link stagingKeyOf} derives and {@link parseVideoKey} refuses:
 *
 *     <prefix>/<scope>/<uuid>/original      ← deleted once the conversion ends
 *
 * The file is always `video.mp4` because every upload is converted to MP4
 * before it is stored, whatever container arrived. The poster's key is derived
 * from the video's, so a row saves one key and never two that can disagree.
 *
 * ## Server-minted, always
 *
 * A caller that could choose its own key could write over any object whose URL
 * it can read. Keys are minted here, from a fresh uuid.
 *
 * ## The SCOPE segment is the tenant boundary
 *
 * `<scope>` is the tenant the video belongs to, so "may this tenant touch this
 * object?" is answered by parsing the key, before any query: a key whose scope
 * is not the caller's parses as `null` through {@link parseVideoKeyInScope}.
 * There is no unscoped shape: this package has no legacy rows to carry.
 *
 * The scope segment is judged by `@12-apps/storage`'s own `isLegalScope`, and the
 * prefix segments follow the same rule (letters, digits, `_` and `-`, no dot, no
 * slash inside a segment), because a video is written through the same drivers,
 * and the local-disk one turns a key into a filesystem path.
 */

/** A prefix: one or more segments of the same alphabet, joined by `/`. */
const PREFIX_SOURCE = '[A-Za-z0-9][A-Za-z0-9_-]*(?:/[A-Za-z0-9][A-Za-z0-9_-]*)*';
const UUID_SOURCE = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

const PREFIX = new RegExp(`^${PREFIX_SOURCE}$`);
const UUID = new RegExp(`^${UUID_SOURCE}$`);
/** What follows `<prefix>/`: the scope, the uuid and the member's leaf. */
const REST = new RegExp(`^([^/]+)/(${UUID_SOURCE})/(video\\.mp4|poster\\.webp)$`);

/** The two members of a stored video. */
export type VideoKeyMember = 'video' | 'poster';

const LEAF: Readonly<Record<VideoKeyMember, string>> = {
  video: 'video.mp4',
  poster: 'poster.webp',
};

/** The staged original's leaf: no extension, because its container is read from the bytes. */
const STAGING_LEAF = 'original';

/** A parsed key. */
export interface VideoKey {
  prefix: string;
  /** The tenant the video belongs to. */
  scope: string;
  /** Shared by the video and its poster. */
  uuid: string;
  member: VideoKeyMember;
}

/** Is `prefix` usable as the keys' leading segments? */
export function isLegalVideoKeyPrefix(prefix: string): boolean {
  return PREFIX.test(prefix);
}

/**
 * Parse `key` minted under `prefix`, or `null` for anything this grammar did
 * not mint: another prefix, a near miss, a traversal.
 */
export function parseVideoKey(key: string, prefix: string): VideoKey | null {
  if (!isLegalVideoKeyPrefix(prefix) || !key.startsWith(`${prefix}/`)) return null;
  const match = REST.exec(key.slice(prefix.length + 1));
  if (!match || !isLegalScope(match[1] ?? '')) return null;
  return {
    prefix,
    scope: match[1] ?? '',
    uuid: match[2] ?? '',
    member: match[3] === LEAF.poster ? 'poster' : 'video',
  };
}

/**
 * Parse `key`, and refuse it (`null`) unless it belongs to `scope`.
 *
 * The one call a route makes before it touches an object on a tenant's behalf.
 */
export function parseVideoKeyInScope(key: string, prefix: string, scope: string): VideoKey | null {
  const parsed = parseVideoKey(key, prefix);
  return parsed && parsed.scope === scope ? parsed : null;
}

/** The keys of one stored video. */
export interface MintedVideoKeys {
  videoKey: string;
  posterKey: string;
}

/** How a key is minted. */
export interface MintVideoKeyInput {
  prefix: string;
  scope: string;
  /** A caller-supplied uuid. Tests only; production mints one per upload. */
  uuid?: string;
}

/** Mint the keys of a new video. Throws on a prefix, scope or uuid the grammar refuses. */
export function mintVideoKeys(input: MintVideoKeyInput): MintedVideoKeys {
  if (!isLegalVideoKeyPrefix(input.prefix)) {
    throw new Error(`Refusing to mint a video key with an unsafe prefix: ${input.prefix}`);
  }
  if (!isLegalScope(input.scope)) {
    throw new Error(`Refusing to mint a video key with an unsafe scope segment: ${input.scope}`);
  }
  const uuid = input.uuid ?? crypto.randomUUID();
  if (!UUID.test(uuid)) throw new Error(`Refusing to mint a video key with a malformed uuid: ${uuid}`);
  const base = `${input.prefix}/${input.scope}/${uuid}`;
  return { videoKey: `${base}/${LEAF.video}`, posterKey: `${base}/${LEAF.poster}` };
}

/** The key of `leaf` in the directory of `videoKey`, or `null` when that is not a video key. */
function siblingOf(videoKey: string, prefix: string, leaf: string): string | null {
  const parsed = parseVideoKey(videoKey, prefix);
  if (!parsed || parsed.member !== 'video') return null;
  return `${parsed.prefix}/${parsed.scope}/${parsed.uuid}/${leaf}`;
}

/** The poster's key for a video key, or `null` when `videoKey` is not one. */
export function posterKeyOf(videoKey: string, prefix: string): string | null {
  return siblingOf(videoKey, prefix, LEAF.poster);
}

/**
 * Where a video's uploaded original waits for its conversion, or `null` when
 * `videoKey` is not a video key. The server's own: no parser here accepts it,
 * so it can never be saved on a row or asked for as a video.
 */
export function stagingKeyOf(videoKey: string, prefix: string): string | null {
  return siblingOf(videoKey, prefix, STAGING_LEAF);
}
