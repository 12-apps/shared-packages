import * as React from 'react';
import { Platform, View, type ViewProps } from 'react-native';

import type { PaneStyle } from './SettingsLayout.shell.native';
import { FieldScrollView } from '../../../platform/scroll-scope.native';

interface SettingsPaneProps extends Pick<ViewProps, 'role' | 'aria-label' | 'testID'> {
  /** `fillHeight`: the pane scrolls by itself while the rail has its own column. */
  fill: boolean;
  wide: boolean;
  style: PaneStyle;
  /** The web's `data-*`, through `webData`. */
  data?: object;
  children: React.ReactNode;
}

/** The scroll view ends with its content: below the breakpoint the page scrolls, and this must not cut it. */
const AS_TALL_AS_ITS_CONTENT = { flexGrow: 0, flexShrink: 0 } as const;

/**
 * The rail's and the panel's box. With `fill` it is a scroll view at EVERY
 * width, only not a moving one below the breakpoint: a view there would remount
 * the open screen when the window crosses it, and lose what was typed.
 */
export function SettingsPane({ fill, wide, style: { frame, inset }, data, children, ...props }: SettingsPaneProps): React.JSX.Element {
  if (!fill) {
    return (
      <View {...props} {...data} style={[frame, inset]}>
        {children}
      </View>
    );
  }
  return (
    <FieldScrollView
      {...props}
      {...data}
      // react-native-web takes every touch from a scroll view that is off, so the page would not scroll from it.
      scrollEnabled={wide || Platform.OS === 'web'}
      style={[wide ? null : AS_TALL_AS_ITS_CONTENT, frame]}
      contentContainerStyle={inset}
    >
      {children}
    </FieldScrollView>
  );
}
