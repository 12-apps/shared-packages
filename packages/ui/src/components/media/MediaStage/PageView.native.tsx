import * as React from 'react';
import { WebView } from 'react-native-webview';

interface PageViewProps {
  html: string;
  /** The address the page answers to. Left out, it has none. */
  baseUrl?: string;
  onWord: (data: string) => void;
  /** The page is there: a script sent before this may have been dropped. */
  onOpen?: () => void;
  /** The page itself did not open. */
  onLost: () => void;
}

/** Where a page of its own with no address is. */
const NOWHERE = 'about:blank';

/**
 * Which page an attempt is on: the `key` of its `PageView`, and what its layout effect calls first.
 *
 * React ends that effect on a screen it hides and runs it again when the screen is shown, and keeps
 * the web view all along. A page says some words only once (the API is there, the start was
 * refused), so an effect that runs again gets a page of its own, and hears them.
 */
export function usePageTurn(): readonly [turn: number, begin: () => void] {
  const [turn, setTurn] = React.useState(0);
  const begun = React.useRef(false);
  const begin = React.useCallback(() => {
    if (begun.current) setTurn((last) => last + 1);
    begun.current = true;
  }, []);
  return [turn, begin];
}

/** The web view of a stage: a page nobody touches, that plays by itself, draws no ground and goes nowhere. */
export const PageView = React.forwardRef<WebView, PageViewProps>(function PageView({ html, baseUrl, onWord, onOpen, onLost }, ref) {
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
      onLoad={onOpen}
      onError={onLost}
      style={{ flex: 1, backgroundColor: 'transparent' }}
    />
  );
});
