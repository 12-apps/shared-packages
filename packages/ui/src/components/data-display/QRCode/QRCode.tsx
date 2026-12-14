import * as React from 'react';

import { QR_DARK, QR_DEFAULT_SIZE, QR_LIGHT, QR_TEST_ID, qrMatrix } from './QRCode.matrix';
import type { QRCodeProps } from './QRCode.types';
import { resolveTestId } from '../../../platform/test-id';

/** A QR code, drawn as one crisp SVG path at any size. */
export function QRCode({ value, size = QR_DEFAULT_SIZE, level, quietZone, title, ...ids }: QRCodeProps): React.JSX.Element {
  const { side, path } = React.useMemo(() => qrMatrix(value, level, quietZone), [value, level, quietZone]);
  return (
    <svg
      role="img"
      aria-label={title}
      width={size}
      height={size}
      viewBox={`0 0 ${side} ${side}`}
      shapeRendering="crispEdges"
      data-testid={resolveTestId(ids, QR_TEST_ID)}
      style={{ display: 'block', flexShrink: 0 }}
    >
      {title ? <title>{title}</title> : null}
      <rect width={side} height={side} fill={QR_LIGHT} />
      <path d={path} fill={QR_DARK} />
    </svg>
  );
}
