import { createElement, forwardRef, useImperativeHandle } from 'react';

interface WebViewProps {
  source: { html: string };
  onMessage: (event: { nativeEvent: { data: string } }) => void;
}

/** The web views drawn, the last one first: what each was given, and the words of its page. */
export const webViews: { html: string; say: (word: Record<string, unknown>) => void }[] = [];

/** `react-native-webview`'s `WebView`, with no page inside. */
export const WebView = forwardRef(function WebView(props: WebViewProps, ref) {
  useImperativeHandle(ref, () => ({ injectJavaScript: () => undefined }));
  webViews.unshift({ html: props.source.html, say: (word) => props.onMessage({ nativeEvent: { data: JSON.stringify(word) } }) });
  return createElement('div', { 'data-testid': 'web-view' });
});
