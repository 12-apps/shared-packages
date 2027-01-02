import * as React from 'react';
import { View } from 'react-native';

import { iconFill } from './icon-color';
import { inkedIcon, sizedIcon } from './inked-icon.native';
import type { InkedIconProps } from './InkedIcon.types';
import { resolveTestId } from '../platform/test-id';
import type { InlineLevel } from '../platform/inline-level';
import { useUiTheme } from '../provider/use-ui-theme.native';

/** The native `InkedIcon`: the house `Icon` handed to it with no colour of its own takes this one, and its `size`. */
export function InkedIcon({ color, ink: step, size, disabled = false, children, ...ids }: InkedIconProps): React.JSX.Element {
  const theme = useUiTheme();
  const { primary, disabled: off } = theme.palette.text;
  const ink = disabled ? off : iconFill(theme, color, primary, step);
  return (
    <View testID={resolveTestId(ids)} style={{ flexDirection: 'row', flexShrink: 0 }}>
      {React.Children.map(children, (icon) => inkedIcon(sizedIcon(icon, size), ink))}
    </View>
  );
}

// An icon's box sits beside what is around it, as the web's inline span does.
(InkedIcon as InlineLevel).inlineLevel = true;
