/**
 * `./youtube-url`: the link parser alone, for a host module that must run outside a browser too.
 * An entry of its own, so the build cannot put it in a chunk with the guard, which reads `document`.
 */
export { parseYouTubeUrl } from './youtube-url';
