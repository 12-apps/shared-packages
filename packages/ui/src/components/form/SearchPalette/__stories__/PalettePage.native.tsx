import type * as React from 'react';
import { Text, View } from 'react-native';

import Inventory2 from '../../../../icons/glyphs/Inventory2';
import { Icon } from '../../../../icons/Icon.native';
import { useUiTheme } from '../../../../provider/use-ui-theme.native';

/** What stands around the palette in its stories, in the colours of the theme that draws it. */
export const PalettePage = ({ children }: { children: React.ReactNode }): React.JSX.Element => {
  const theme = useUiTheme();
  return <View style={{ maxWidth: 640, padding: 24, backgroundColor: theme.palette.background.default }}>{children}</View>;
};

/** The icon that leads a result with no picture. */
export const ResultIcon = (): React.JSX.Element => (
  <Icon glyph={Inventory2} size="sm" color={useUiTheme().palette.text.secondary} />
);

/** What the palette says before anything is typed. */
export const EmptyHint = ({ children }: { children: string }): React.JSX.Element => (
  <View style={{ paddingVertical: 8, paddingHorizontal: 16 }}>
    <Text style={{ color: useUiTheme().palette.text.secondary, fontSize: 13 }}>{children}</Text>
  </View>
);
