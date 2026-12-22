import type { JSX } from 'react';

import { HTML_FRAME_GROUND, HTML_FRAME_TEST_ID, HTML_FRAME_WIDTH } from './HtmlFrame.metrics';
import type { HtmlFrameProps } from './HtmlFrame.types';
import { resolveTestId } from '../../../platform/test-id';

/** One HTML document, shown and nothing more. See HtmlFrame.md. */
export function HtmlFrame({ html, title, width = HTML_FRAME_WIDTH, height, ...ids }: HtmlFrameProps): JSX.Element {
  return (
    <iframe
      // An empty `sandbox` is every restriction: no script, no form, no new window, no way to the page around it.
      sandbox=""
      srcDoc={html}
      title={title}
      data-testid={resolveTestId(ids, HTML_FRAME_TEST_ID)}
      style={{ display: 'block', width, height, border: 0, backgroundColor: HTML_FRAME_GROUND }}
    />
  );
}
