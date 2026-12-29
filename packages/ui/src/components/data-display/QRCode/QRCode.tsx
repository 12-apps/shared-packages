import { useTheme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { QR_DARK, QR_DEFAULT_SIZE, QR_LIGHT, QR_TEST_ID, qrMatrix } from './QRCode.matrix';
import type { QRCodeProps } from './QRCode.types';
import { resolveTestId } from '../../../platform/test-id';
import { lengthCss } from '../../layout/Box/box-px-css';

/** A QR code, drawn as one crisp SVG path; `size` is design px through the theme's type scale, or a fixed `px(N)`. */
export function QRCode({ value, size = QR_DEFAULT_SIZE, level, quietZone, title, ...ids }: QRCodeProps): React.JSX.Element {
  const theme = useTheme();
  const edge = lengthCss(theme, size);
  const { side, path } = React.useMemo(() => qrMatrix(value, level, quietZone), [value, level, quietZone]);
  return (
    <svg
      role="img"
      aria-label={title}
      viewBox={`0 0 ${side} ${side}`}
      shapeRendering="crispEdges"
      data-testid={resolveTestId(ids, QR_TEST_ID)}
      style={{ display: 'block', flexShrink: 0, width: edge, height: edge }}
    >
      {title ? <title>{title}</title> : null}
      <rect width={side} height={side} fill={QR_LIGHT} />
      <path d={path} fill={QR_DARK} />
    </svg>
  );
}
