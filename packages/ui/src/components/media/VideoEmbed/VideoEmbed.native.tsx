import * as React from 'react';
import { Linking, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { isVideoId, PLAYER_ORIGIN, playerUrl, watchPlayer, type PlayerWatch } from './VideoEmbed.core';
import { VIDEO_RATIO, VIDEO_TEST_ID } from './VideoEmbed.metrics';
import { playerPage, sayScript } from './VideoEmbed.page.native';
import type { VideoEmbedProps } from './VideoEmbed.types.native';
import { resolveTestId } from '../../../platform/test-id';
import type { InlineLevel } from '../../../platform/inline-level';

/** The web's `VideoEmbed` on a device: the same player, in `react-native-webview`. */
export function VideoEmbed(props: VideoEmbedProps): React.JSX.Element {
  const address = playerUrl(props, PLAYER_ORIGIN);
  return <Attempt key={address} address={address} {...props} />;
}

(VideoEmbed as InlineLevel).inlineLevel = false;

/** The page itself may load, and what its frames load; the page never goes anywhere else. */
const staysOnPage = ({ url, isTopFrame }: { url: string; isTopFrame: boolean }): boolean =>
  !isTopFrame || url.replace(/\/$/, '') === PLAYER_ORIGIN;

/** A link of the player that asks for a new window opens outside the app, or nowhere. */
function openOutside(url: string): void {
  if (url.startsWith('https://')) Linking.openURL(url).catch(() => undefined);
}

/** One loaded address. A new address is a new `key`, so everything here starts over with it. */
function Attempt({
  address,
  videoId,
  title,
  autoPlay = false,
  onError,
  onReady,
  ...ids
}: VideoEmbedProps & { address: string }): React.JSX.Element {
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
  }, [valid]);

  // Written once: a title that changes later must not reload the player.
  const [source] = React.useState(() => ({ html: playerPage(address, title), baseUrl: PLAYER_ORIGIN }));

  return (
    <View testID={resolveTestId(ids, VIDEO_TEST_ID)} style={{ width: '100%', aspectRatio: VIDEO_RATIO }}>
      {valid ? (
        <WebView
          ref={view}
          source={source}
          originWhitelist={['https://*', 'about:*']}
          accessibilityLabel={title}
          allowsInlineMediaPlayback
          allowsFullscreenVideo
          mediaPlaybackRequiresUserAction={!autoPlay}
          scrollEnabled={false}
          onShouldStartLoadWithRequest={staysOnPage}
          onOpenWindow={(event) => openOutside(event.nativeEvent.targetUrl)}
          onMessage={(event) => watching.current?.hear(event.nativeEvent.data)}
          onError={() => watching.current?.fail('offline')}
          style={{ flex: 1, backgroundColor: 'transparent' }}
        />
      ) : null}
    </View>
  );
}
