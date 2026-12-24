import * as React from 'react';
import { View } from 'react-native';
import { parse, SvgAst } from 'react-native-svg';

import { DRAWING_TEST_ID } from './Drawing.base';
import { deviceSafe } from './Drawing.device';
import { svgDocument } from './Drawing.markup';
import { keptSpaces } from './Drawing.spaces';
import type { DrawingProps } from './Drawing.types.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { resolveTestId } from '../../../platform/test-id';

/**
 * What fails only while drawing (a root `transform` that cannot be read) would
 * take the screen down; this leaves the box empty instead.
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

/** The document parsed for the device, or `null` when its tags cannot be read. */
function read(markup: string): ReturnType<typeof parse> {
  try {
    return parse(keptSpaces(markup), deviceSafe);
  } catch (error) {
    // eslint-disable-next-line no-console -- an unreadable document has no other channel.
    console.error(error);
    return null;
  }
}

/**
 * An SVG document drawn from its text, on `react-native-svg`. Text that is not
 * a drawing leaves the box empty, at its size.
 */
export function Drawing({ svg, width, height, label, ...ids }: DrawingProps): React.JSX.Element {
  const markup = React.useMemo(() => svgDocument(svg), [svg]);
  const ast = React.useMemo(() => (markup === null ? null : read(markup)), [markup]);
  // Handed to the root in place of the document's own `width` and `height`.
  const box = React.useMemo(() => ({ width, height }), [width, height]);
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
      {ast === null ? null : (
        // Keyed by the text, so a boundary that failed tries the next one.
        <DrawingBoundary key={markup}>
          <SvgAst ast={ast} override={box} />
        </DrawingBoundary>
      )}
    </View>
  );
}

// The web's picture is `display: block`, and so is the box it keeps when there is none to draw.
(Drawing as InlineLevel).inlineLevel = false;
