import * as React from 'react';
import { WebView } from 'react-native-webview';

interface PageViewProps {
  html: string;
  /** The address the page answers to. Left out, it has none. */
  baseUrl?: string;
  onWord: (data: string) => void;
  /** The page itself did not open. */
  onLost: () => void;
}

/** Where a page of its own with no address is. */
const NOWHERE = 'about:blank';

/** The web view of a stage: a page nobody touches, that plays by itself, draws no ground and goes nowhere. */
export const PageView = React.forwardRef<WebView, PageViewProps>(function PageView({ html, baseUrl, onWord, onLost }, ref) {
  // Written once: a page is one attempt, and a new source would load it again.
  const [source] = React.useState(() => ({ html, ...(baseUrl === undefined ? undefined : { baseUrl }) }));
  return (
    <WebView
      ref={ref}
      source={source}
      originWhitelist={['https://*', 'about:*']}
      allowsInlineMediaPlayback
      mediaPlaybackRequiresUserAction={false}
      scrollEnabled={false}
      onShouldStartLoadWithRequest={({ url, isTopFrame }) => !isTopFrame || url.replace(/\/$/, '') === (baseUrl ?? NOWHERE)}
      onMessage={(event) => onWord(event.nativeEvent.data)}
      onError={onLost}
      style={{ flex: 1, backgroundColor: 'transparent' }}
    />
  );
});
