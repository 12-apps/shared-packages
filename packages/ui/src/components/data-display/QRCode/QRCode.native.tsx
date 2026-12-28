import * as React from 'react';
import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { QR_DARK, QR_DEFAULT_SIZE, QR_LIGHT, QR_TEST_ID, qrMatrix } from './QRCode.matrix';
import type { QRCodeProps } from './QRCode.types.native';
import { resolveTestId } from '../../../platform/test-id';
import type { InlineLevel } from '../../../platform/inline-level';
import { pxAsDp } from '../../layout/Box/box-px';

/** A QR code on `react-native-svg`: the same matrix and path as the web's. */
export function QRCode({ value, size = QR_DEFAULT_SIZE, level, quietZone, title, ...ids }: QRCodeProps): React.JSX.Element {
  const edge = pxAsDp(size);
  const { side, path } = React.useMemo(() => qrMatrix(value, level, quietZone), [value, level, quietZone]);
  return (
    <View
      role="img"
      aria-label={title}
      testID={resolveTestId(ids, QR_TEST_ID)}
      style={{ width: edge, height: edge, flexShrink: 0 }}
    >
      <Svg width={edge} height={edge} viewBox={`0 0 ${side} ${side}`}>
        <Rect width={side} height={side} fill={QR_LIGHT} />
        <Path d={path} fill={QR_DARK} />
      </Svg>
    </View>
  );
}

(QRCode as InlineLevel).inlineLevel = false;
