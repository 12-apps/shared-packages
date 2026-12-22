import { useTheme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { DRAWING_TEST_ID } from './Drawing.base';
import { svgDataUri, svgDocument } from './Drawing.markup';
import type { DrawingProps } from './Drawing.types';
import { resolveTestId } from '../../../platform/test-id';
import { rem } from '../../../tokens/relative';

/**
 * An SVG document drawn from its text, as an `<img>` over a data URI. Text that
 * is not a drawing leaves the box empty, at its size, and never the browser's
 * broken-picture icon.
 */
export function Drawing({ svg, width, height, label, ...ids }: DrawingProps): React.JSX.Element {
  const theme = useTheme();
  const src = React.useMemo(() => {
    const markup = svgDocument(svg);
    return markup === null ? null : svgDataUri(markup);
  }, [svg]);
  // The URL the browser refused, not a flag: a new text gets its own try.
  const [refused, setRefused] = React.useState<string | null>(null);

  const shared = {
    'aria-hidden': label ? undefined : true,
    'data-testid': resolveTestId(ids, DRAWING_TEST_ID),
    style: { display: 'block', flexShrink: 0, width: rem(theme, width), height: rem(theme, height) },
  };

  if (src === null || src === refused) {
    return <span {...shared} role={label ? 'img' : undefined} aria-label={label || undefined} />;
  }
  return <img {...shared} src={src} alt={label ?? ''} onError={() => setRefused(src)} />;
}
