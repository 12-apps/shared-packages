import * as React from 'react';
import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { DRAWING_TEST_ID } from './Drawing.base';
import { svgDocument } from './Drawing.markup';
import type { DrawingProps } from './Drawing.types.native';
import { resolveTestId } from '../../../platform/test-id';

/**
 * `SvgXml` catches what fails while it parses; an attribute it only reads while
 * drawing (a broken `transform`) throws past it and would take the screen down.
 */
class DrawingBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override render(): React.ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}

/**
 * An SVG document drawn from its text, on `react-native-svg`. Text that is not
 * a drawing leaves the box empty, at its size.
 */
export function Drawing({ svg, width, height, label, ...ids }: DrawingProps): React.JSX.Element {
  const markup = React.useMemo(() => svgDocument(svg), [svg]);
  const decorative = !label;

  return (
    <View
      accessible={!decorative}
      role={decorative ? undefined : 'img'}
      aria-label={label || undefined}
      aria-hidden={decorative ? true : undefined}
      accessibilityElementsHidden={decorative}
      importantForAccessibility={decorative ? 'no-hide-descendants' : 'auto'}
      testID={resolveTestId(ids, DRAWING_TEST_ID)}
      style={{ width, height, flexShrink: 0 }}
    >
      {markup === null ? null : (
        // Keyed by the text: `SvgXml` cannot parse again after a failed parse.
        <DrawingBoundary key={markup}>
          <SvgXml xml={markup} width={width} height={height} />
        </DrawingBoundary>
      )}
    </View>
  );
}
