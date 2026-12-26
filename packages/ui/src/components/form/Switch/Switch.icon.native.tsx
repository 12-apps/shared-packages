import * as React from 'react';
import { StyleSheet, View } from 'react-native';

import { SWITCH_ICON } from './Switch.metrics';
import { renderTextChildren } from '../../../platform/text-children';

/**
 * One of the two icons overlaid on the track.
 *
 * The web centres a hidden icon on the track and pins a shown one to `left: 4`
 * (or `right: 4`) with a `translate(∓50%)` — which puts half of it outside the
 * track. Same arithmetic here, in px.
 */
export function SwitchIcon({
  icon,
  shown,
  animated,
  size,
  side,
  width,
  ink,
}: {
  icon: React.ReactNode;
  /** A text icon's colour: the web's, the checked ink on the filled track, `text.secondary` off it. */
  ink: string;
  shown: boolean;
  animated: boolean;
  size: number;
  side: 'on' | 'off';
  width: number;
}): React.JSX.Element {
  const half = size / 2;
  const offset = shown ? SWITCH_ICON.inset - half : width / 2 - half;
  return (
    <View
      style={[
        styles.icon,
        side === 'on' ? { left: offset } : { right: offset },
        {
          width: size,
          height: size,
          opacity: shown ? 1 : 0,
          transform: [{ translateY: -half }, { scale: shown && animated ? 1 : SWITCH_ICON.hiddenScale }],
        },
      ]}
    >
      {renderTextChildren(icon, { color: ink, fontSize: size })}
    </View>
  );
}

const styles = StyleSheet.create({
  icon: {
    position: 'absolute',
    top: '50%',
    zIndex: 2,
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'none',
  },
});
