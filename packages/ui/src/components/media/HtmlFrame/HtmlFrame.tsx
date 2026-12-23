import { useTheme, type Theme } from '@mui/material/styles/index.js';
import type { JSX } from 'react';

import type { HtmlFrameSize } from './HtmlFrame.base';
import { HTML_FRAME_TEST_ID, HTML_FRAME_WIDTH } from './HtmlFrame.metrics';
import type { HtmlFrameProps } from './HtmlFrame.types';
import { resolveTestId } from '../../../platform/test-id';
import { DOCUMENT_PAPER } from '../../../tokens/ink.core';
import { rem } from '../../../tokens/relative';
import { parsePx } from '../../layout/Box/box-px';

function cssSize(theme: Theme, size: HtmlFrameSize): string {
  const px = parsePx(size);
  if (px !== null) return `${px}px`;
  return typeof size === 'number' ? rem(theme, size) : size;
}

/** One HTML document, shown and nothing more. See HtmlFrame.md. */
export function HtmlFrame({ html, title, width = HTML_FRAME_WIDTH, maxWidth, height, ...ids }: HtmlFrameProps): JSX.Element {
  const theme = useTheme();
  return (
    <iframe
      // An empty `sandbox` is every restriction: no script, no form, no new window, no way to the page around it.
      sandbox=""
      srcDoc={html}
      title={title}
      data-testid={resolveTestId(ids, HTML_FRAME_TEST_ID)}
      style={{
        display: 'block',
        width: cssSize(theme, width),
        maxWidth: maxWidth === undefined ? undefined : cssSize(theme, maxWidth),
        height: cssSize(theme, height),
        border: 0,
        backgroundColor: DOCUMENT_PAPER,
        // Never the page's scheme: on a dark page a document that turns dark gets white text and no ground of its
        // own, so it lands on this white. Beside a light frame the browser paints that document's dark ground.
        colorScheme: 'light',
      }}
    />
  );
}
