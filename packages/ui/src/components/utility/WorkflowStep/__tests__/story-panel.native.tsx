import * as React from 'react';
import { Text, View, type ViewStyle } from 'react-native';

import { useUiTheme } from '../../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../../tokens/mui-type';
import type { UiTheme } from '../../../../tokens/theme';

/** How a panel sits among its siblings: alone, with room under it, or sharing a row's width. */
export type StoryPanelFit = 'alone' | 'spaced' | 'grow';

export interface StoryPanelProps {
  title: string;
  fit?: StoryPanelFit;
  children: React.ReactNode;
}

function fitStyle(theme: UiTheme, fit: StoryPanelFit): ViewStyle {
  if (fit === 'spaced') return { marginBottom: theme.spacing(3) };
  return fit === 'grow' ? { flex: 1 } : {};
}

/**
 * One titled example in the WorkflowStep stories on native. The native preview
 * mounts no MUI theme, so a raw MUI paper stays white at night under the
 * theme's white text: this panel paints the theme's own paper and ink instead.
 */
export function StoryPanel({ title, fit = 'alone', children }: StoryPanelProps): React.JSX.Element {
  const theme = useUiTheme();
  const panel: ViewStyle = {
    padding: theme.spacing(3),
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.palette.divider,
    backgroundColor: theme.palette.background.paper,
    ...fitStyle(theme, fit),
  };
  return (
    <View style={panel}>
      <Text role="heading" aria-level={3} style={{ ...muiTypeStyle(theme, 'h6'), color: theme.palette.text.primary, marginBottom: theme.spacing(2) }}>
        {title}
      </Text>
      {children}
    </View>
  );
}
