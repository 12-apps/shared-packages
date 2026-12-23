import { HtmlFrame } from '@12-apps/ui/media/HtmlFrame';
import * as React from 'react';

import { Section } from './Section';

const EMAIL = '<!doctype html><html><body><h1>Your receipt</h1><p>Thank you for your order.</p></body></html>';

/**
 * FUT-8178's HtmlFrame through the PUBLISHED native build. `react-native-webview`
 * has no browser build: here its own "not supported" line stands in for the
 * document, so `html-frame.spec.ts` reads the frame around it, and the android
 * bundle check reads that the real web view is in there.
 */
export function HtmlFrameSection(): React.JSX.Element {
  return (
    <Section title="HtmlFrame" testID="section-html-frame">
      <HtmlFrame html={EMAIL} title="Preview: Your receipt" height={160} testID="html-frame-full" />
      <HtmlFrame html={EMAIL} title="Preview: Your receipt, narrow" width={240} height={120} testID="html-frame-narrow" />
    </Section>
  );
}
