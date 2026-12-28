import type { VideoUploadCore } from '../core';
import type { VideoUploadActionLabels, VideoUploadLocale, WebVideoUploadMessages } from './copy';
import { webVideoUploadActionLabels, webVideoUploadMessages } from './locales';
import {
  useBoundVideoUpload,
  type UseVideoUploadOptions,
  type VideoUploadBinding,
  type VideoUploadState,
} from './use-video-upload';
import { VideoUploadActions, type VideoUploadActionsProps } from './video-upload-actions';
import { VideoUploadTile, type VideoUploadTileProps } from './video-upload-tile';

export interface WebVideoUploadConfig {
  /** Where the host mounted `createVideoUploadRouter`, with its origin or path ("/api"). */
  apiBase: string;
  /**
   * Query parameters appended to every request (the upload and the status read), each
   * URL-encoded, for a host that scopes its uploads (`{ tenant: 'my-store' }` gives
   * `?tenant=my-store`).
   */
  query?: Record<string, string>;
  /** The SAME core the host builds for the server: the limits, the allowlist and the key prefix come from it. */
  core: VideoUploadCore;
  /** The language of the package's own sentences. Default `pt-BR`. */
  locale?: VideoUploadLocale;
  /** The host's own words for any refusal or failure. */
  messages?: Partial<WebVideoUploadMessages>;
  /** The URL a stored key (the video's poster) is served at. Absent: the tile has no poster, only its neutral ground. */
  mediaUrl?: (key: string) => string;
  /** The cookies go with the requests. Default `include`. */
  credentials?: 'include' | 'same-origin';
  /** For a test: the status request. */
  fetchImpl?: typeof fetch;
  /** For a test: the upload request (jsdom fires no upload events). */
  xhrFactory?: () => XMLHttpRequest;
}

export interface WebVideoUpload {
  useVideoUpload: (options: UseVideoUploadOptions) => VideoUploadState;
  VideoUploadTile: (props: VideoUploadTileProps) => React.ReactNode;
  /** The buttons below the row, worded in the package language; `labels` replaces any word. */
  VideoUploadActions: (props: Omit<VideoUploadActionsProps, 'labels'> & { labels?: Partial<VideoUploadActionLabels> }) => React.ReactNode;
  /** Every sentence this binding can show. */
  messages: WebVideoUploadMessages;
}

/**
 * Bind the web half of the video upload to one host: its API base, its core, its language
 * and its poster URLs. Call it once, at module level.
 */
export function createWebVideoUpload(config: WebVideoUploadConfig): WebVideoUpload {
  const { apiBase, query, core, locale = 'pt-BR', credentials = 'include', mediaUrl, fetchImpl, xhrFactory } = config;
  const { maxBytes, maxSeconds, maxPerScope } = core.limits;
  const messages = webVideoUploadMessages(locale, { maxBytes, maxSeconds, maxPerScope }, config.messages);
  const binding: VideoUploadBinding = { apiBase, query, core, messages, mediaUrl, fetchImpl, xhrFactory, credentials };

  function useVideoUpload(options: UseVideoUploadOptions): VideoUploadState {
    return useBoundVideoUpload(binding, options);
  }

  const words = webVideoUploadActionLabels(locale);
  function BoundActions({ labels, ...props }: Omit<VideoUploadActionsProps, 'labels'> & { labels?: Partial<VideoUploadActionLabels> }) {
    return <VideoUploadActions {...props} labels={{ ...words, ...labels }} />;
  }

  return { useVideoUpload, VideoUploadTile, VideoUploadActions: BoundActions, messages };
}
