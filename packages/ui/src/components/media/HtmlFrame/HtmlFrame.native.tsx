import * as React from 'react';
import { View } from 'react-native';
import { WebView } from 'react-native-webview';

import { HTML_FRAME_TEST_ID, HTML_FRAME_WIDTH } from './HtmlFrame.metrics';
import type { HtmlFrameProps } from './HtmlFrame.types.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { resolveTestId } from '../../../platform/test-id';
import { DOCUMENT_PAPER } from '../../../tokens/ink.core';
import { pxAsDp } from '../../layout/Box/box-px';

/** Where the web view puts a document it is handed as a string. */
const OWN_DOCUMENT = 'about:blank';
/**
 * Every address, so each one is asked of {@link ownDocumentOnly}. The library
 * hands an address its list does not name to the device instead
 * (`Linking.openURL`), so a shorter list would open links outside the app.
 */
const ASK_FOR_ALL = ['*'];

/**
 * The document's own first load, and nothing after it: a link or a refresh goes
 * nowhere. Android does not ask about a frame inside the document (NATIVE-NOTES.md).
 */
const ownDocumentOnly = ({ url, navigationType }: { url: string; navigationType: string }): boolean =>
  url === OWN_DOCUMENT && navigationType !== 'click';

/** A link that asks for a new window gets none. */
const openNoWindow = (): void => undefined;

/** The web's `HtmlFrame` on a device: the same document, in `react-native-webview`. */
export function HtmlFrame({ html, title, width = HTML_FRAME_WIDTH, maxWidth, height, ...ids }: HtmlFrameProps): React.JSX.Element {
  // Held while the document is the same: a new object could load it again.
  const source = React.useMemo(() => ({ html }), [html]);

  return (
    <View
      testID={resolveTestId(ids, HTML_FRAME_TEST_ID)}
      style={{ width: pxAsDp(width), maxWidth: pxAsDp(maxWidth), height: pxAsDp(height), backgroundColor: DOCUMENT_PAPER }}
    >
      <WebView
        source={source}
        accessibilityLabel={title}
        javaScriptEnabled={false}
        originWhitelist={ASK_FOR_ALL}
        onShouldStartLoadWithRequest={ownDocumentOnly}
        onOpenWindow={openNoWindow}
        // iOS makes a phone number in plain text a link unless told not to, and previews a link held down.
        dataDetectorTypes="none"
        allowsLinkPreview={false}
        // Android: the document scrolls inside a screen that scrolls too.
        nestedScrollEnabled
        style={{ flex: 1, backgroundColor: DOCUMENT_PAPER }}
      />
    </View>
  );
}

// The web's `<iframe>` is `display: block`, whatever its width.
(HtmlFrame as InlineLevel).inlineLevel = false;
