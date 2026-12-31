import * as React from 'react';
import { Animated, Platform } from 'react-native';

import type { CollapsibleChevronProps } from './Collapsible.base';
import { COLLAPSIBLE_CHEVRON_MS } from './Collapsible.metrics';
import { GlyphIcon } from '../../../icons/GlyphIcon.native';
import ExpandMore from '../../../icons/glyphs/ExpandMore';
import type { InlineLevel } from '../../../platform/inline-level';
import { useReducedMotion } from '../../../platform/reduced-motion.native';

/** The native chevron of a toggle the caller draws, as the web's. */
export function CollapsibleChevron({ open, size = 'sm', color = 'neutral', ...rest }: CollapsibleChevronProps): React.JSX.Element {
  const reduced = useReducedMotion();
  const turn = React.useRef(new Animated.Value(open ? 1 : 0)).current;
  React.useEffect(() => {
    const timing = Animated.timing(turn, { toValue: open ? 1 : 0, duration: reduced ? 0 : COLLAPSIBLE_CHEVRON_MS, useNativeDriver: Platform.OS !== 'web' });
    timing.start();
    return () => timing.stop();
  }, [open, reduced, turn]);
  const rotate = turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });
  return (
    <Animated.View aria-hidden style={{ transform: [{ rotate }] }}>
      <GlyphIcon {...rest} glyph={ExpandMore} size={size} color={color} />
    </Animated.View>
  );
}

(CollapsibleChevron as InlineLevel).inlineLevel = true;
