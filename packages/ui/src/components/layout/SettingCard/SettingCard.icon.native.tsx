import * as React from 'react';
import { View } from 'react-native';

import { bodyTextLook } from './SettingCard.look.native';
import { inkedIcon } from '../../../icons/inked-icon.native';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

/** The decorative icon before a setting's title, in the quiet ink; a character given as the icon is drawn as text. */
export function SettingIcon({ icon }: { icon: React.ReactNode }): React.JSX.Element | null {
  const theme = useUiTheme();
  if (!icon) return null;
  const color = theme.palette.text.secondary;
  return <View aria-hidden>{renderTextChildren(inkedIcon(icon, color), { ...bodyTextLook(theme), color })}</View>;
}
