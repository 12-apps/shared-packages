import * as React from 'react';
import { View } from 'react-native';

import type { MenubarSeparatorProps } from './Menubar.types.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

/** The rule between two entries, turned ninety degrees from the bar it divides. */
export function MenubarSeparator({ orientation = 'horizontal', style }: MenubarSeparatorProps): React.JSX.Element {
  const theme = useUiTheme();
  const rule =
    orientation === 'horizontal'
      ? { width: 1, marginHorizontal: theme.spacing(1) }
      : { height: 1, marginVertical: theme.spacing(1) };
  return (
    <View
      role="separator"
      style={[{ alignSelf: 'stretch', flexShrink: 0, backgroundColor: theme.palette.divider }, rule, style]}
    />
  );
}
MenubarSeparator.displayName = 'MenubarSeparator';
(MenubarSeparator as InlineLevel).inlineLevel = false;
