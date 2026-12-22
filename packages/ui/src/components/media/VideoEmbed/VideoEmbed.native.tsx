import * as React from 'react';
import { View } from 'react-native';
import { WebView } from 'react-native-webview';

import { isVideoId, PLAYER_ORIGIN, playerUrl, watchPlayer, type PlayerWatch } from './VideoEmbed.core';
import { VIDEO_RATIO, VIDEO_TEST_ID } from './VideoEmbed.metrics';
import { playerPage, sayScript } from './VideoEmbed.page.native';
import type { VideoEmbedProps } from './VideoEmbed.types.native';
import { resolveTestId } from '../../../platform/test-id';

/** The web's `VideoEmbed` on a device: the same player, in `react-native-webview`. */
export function VideoEmbed({
  videoId,
  title,
  autoPlay = false,
  captionLanguage,
  onError,
  onReady,
  ...ids
}: VideoEmbedProps): React.JSX.Element {
  const view = React.useRef<WebView>(null);
  const watching = React.useRef<PlayerWatch | null>(null);
  const latest = React.useRef({ onError, onReady });
  React.useEffect(() => {
    latest.current = { onError, onReady };
  });
  const valid = isVideoId(videoId);

  React.useEffect(() => {
    const watch = watchPlayer({
      say: (message) => view.current?.injectJavaScript(sayScript(message)),
      onReady: () => latest.current.onReady?.(),
      onError: (reason) => latest.current.onError?.(reason),
    });
    watching.current = watch;
    if (!valid) watch.fail('invalid');
    return () => {
      watching.current = null;
      watch.stop();
    };
  }, [videoId, valid]);

  const source = React.useMemo(
    () => ({ html: playerPage(playerUrl({ videoId, autoPlay, captionLanguage }, PLAYER_ORIGIN), title), baseUrl: PLAYER_ORIGIN }),
    [videoId, autoPlay, captionLanguage, title],
  );

  return (
    <View testID={resolveTestId(ids, VIDEO_TEST_ID)} style={{ width: '100%', aspectRatio: VIDEO_RATIO }}>
      {valid ? (
        <WebView
          key={videoId}
          ref={view}
          source={source}
          originWhitelist={['https://*', 'about:*']}
          accessibilityLabel={title}
          allowsInlineMediaPlayback
          allowsFullscreenVideo
          mediaPlaybackRequiresUserAction={!autoPlay}
          scrollEnabled={false}
          onMessage={(event) => watching.current?.hear(event.nativeEvent.data)}
          onError={() => watching.current?.fail('offline')}
          style={{ flex: 1, backgroundColor: 'transparent' }}
        />
      ) : null}
    </View>
  );
}
