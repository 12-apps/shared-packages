import * as React from 'react';
import { View, type DimensionValue } from 'react-native';

import { useUiTheme } from '../../../../provider/use-ui-theme.native';

/** The page a setting sits on. The native preview paints no ground, and a dark story needs one. */
export function StoryGround({ children }: { children: React.ReactNode }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View style={{ padding: 16, minHeight: '100vh' as DimensionValue, backgroundColor: theme.palette.background.default }}>
      <View style={{ maxWidth: 520 }}>{children}</View>
    </View>
  );
}
