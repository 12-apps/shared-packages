import * as React from 'react';
import { View } from 'react-native';

import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { PanelFrameContext, contentInset } from './StackedModal.content';

/** The skeleton under the loading veil: the web's title bar, two lines and a block. */
export function ContentSkeleton(): React.JSX.Element {
  const theme = useUiTheme();
  const tint = { backgroundColor: theme.palette.action.hover, borderRadius: theme.spacing(0.5) };
  const { all } = contentInset(React.useContext(PanelFrameContext));
  return (
    <View style={{ padding: theme.spacing(all), gap: theme.spacing(1) }}>
      <View style={[tint, { width: '60%', height: 32 }]} />
      <View style={[tint, { height: 16 }]} />
      <View style={[tint, { height: 16 }]} />
      <View style={[tint, { height: 200, marginTop: theme.spacing(1) }]} />
    </View>
  );
}
