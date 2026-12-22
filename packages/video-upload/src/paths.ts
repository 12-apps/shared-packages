/**
 * Where the endpoints sit, relative to the host's mount: one spelling for the
 * routes that answer and the browser half that calls them.
 */
export const VIDEO_UPLOAD_PATHS = {
  upload: '/uploads/video',
  fromUrl: '/uploads/video/from-url',
  status: '/uploads/video/:key/status',
} as const;

/**
 * The status read's path for one video. The key holds slashes, so it travels
 * URL-encoded, as ONE path segment.
 */
export function videoStatusPath(videoKey: string): string {
  return VIDEO_UPLOAD_PATHS.status.replace(':key', () => encodeURIComponent(videoKey));
}
