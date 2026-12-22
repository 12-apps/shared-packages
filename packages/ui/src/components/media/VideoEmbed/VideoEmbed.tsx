import * as React from 'react';

import { isVideoId, PLAYER_ORIGIN, playerUrl, watchPlayer } from './VideoEmbed.core';
import { VIDEO_RATIO, VIDEO_TEST_ID } from './VideoEmbed.metrics';
import type { VideoEmbedProps } from './VideoEmbed.types';
import { resolveTestId } from '../../../platform/test-id';

const ALLOW = 'autoplay; encrypted-media; fullscreen; picture-in-picture';

/**
 * A provider's player in a 16:9 box as wide as its parent. Nothing is asked of
 * the provider until it mounts, so a host mounts it on the viewer's press.
 */
export function VideoEmbed({
  videoId,
  title,
  autoPlay = false,
  captionLanguage,
  onError,
  onReady,
  ...ids
}: VideoEmbedProps): React.JSX.Element {
  const frame = React.useRef<HTMLIFrameElement>(null);
  const latest = React.useRef({ onError, onReady });
  React.useEffect(() => {
    latest.current = { onError, onReady };
  });
  const valid = isVideoId(videoId);
  // One attempt is one loaded address: whatever changes it reloads the player and starts a new watch.
  const address = playerUrl({ videoId, autoPlay, captionLanguage }, globalThis.location?.origin);

  React.useEffect(() => {
    const watch = watchPlayer({
      say: (message) => frame.current?.contentWindow?.postMessage(message, PLAYER_ORIGIN),
      onReady: () => latest.current.onReady?.(),
      onError: (reason) => latest.current.onError?.(reason),
    });
    if (!valid) watch.fail('invalid');
    else if (!navigator.onLine) watch.fail('offline');
    const hear = (message: MessageEvent): void => {
      if (message.origin !== PLAYER_ORIGIN || message.source !== frame.current?.contentWindow) return;
      watch.hear(message.data);
    };
    window.addEventListener('message', hear);
    return () => {
      window.removeEventListener('message', hear);
      watch.stop();
    };
  }, [address, valid]);

  React.useEffect(() => {
    if (autoPlay) frame.current?.focus({ preventScroll: true });
  }, [autoPlay]);

  return (
    <div data-testid={resolveTestId(ids, VIDEO_TEST_ID)} style={{ width: '100%', aspectRatio: VIDEO_RATIO }}>
      {valid ? (
        <iframe
          key={address}
          ref={frame}
          src={address}
          title={title}
          allow={ALLOW}
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          style={{ display: 'block', width: '100%', height: '100%', border: 0 }}
        />
      ) : null}
    </div>
  );
}
