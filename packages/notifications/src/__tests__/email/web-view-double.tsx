import type { JSX } from 'react';

/**
 * `react-native-webview` in the native lane (`vitest.native.config.ts` aliases
 * it here): a device's web view has no DOM form, so this one holds the document
 * it was handed, where a test can read it.
 */
export function WebView({ source }: { source: { html: string } }): JSX.Element {
  return <div data-testid="web-view" data-html={source.html} />;
}
