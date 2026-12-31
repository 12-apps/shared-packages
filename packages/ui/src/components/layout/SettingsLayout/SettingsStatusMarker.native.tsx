import * as React from 'react';
import { Text, View, type ViewStyle } from 'react-native';

import type { SettingsNavStatus } from './SettingsLayout.base';
import { statusMarkStyle, statusWordStyle } from './SettingsLayout.look.native';
import { STATUS_LOCK_SIZE, STATUS_WORD } from './SettingsLayout.metrics';
import type { SettingsStatusMarkerProps, SettingsStatusWordProps } from './SettingsLayout.types.native';
import { Icon } from '../../../icons/Icon.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

const ROW: ViewStyle = { flexDirection: 'row', alignItems: 'center', flexShrink: 0 };

/** The web's `data-status`: react-native-web writes it from `dataSet`, and a device ignores it. */
function statusData(status: SettingsNavStatus): object {
  return { dataSet: { status } };
}

/**
 * The native situation marker: a dot, a ring, or a padlock when the plan does
 * not include the section. With `label` an image of that name; without, hidden
 * from assistive technology. React Native has no visually hidden text, so a
 * pressable row that holds a marker says the label in its OWN name and leaves
 * it out here, or a device would read it twice.
 */
export function SettingsStatusMarker({ status, label, testId }: SettingsStatusMarkerProps): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View
      role={label ? 'img' : undefined}
      aria-label={label ? label : undefined}
      aria-hidden={label ? undefined : true}
      testID={testId}
      style={ROW}
      {...statusData(status)}
    >
      {status === 'locked' ? (
        <Icon name="LockOutlined" size={STATUS_LOCK_SIZE} color={theme.palette.text.disabled} />
      ) : (
        <View style={statusMarkStyle(theme, status)} />
      )}
    </View>
  );
}

SettingsStatusMarker.displayName = 'SettingsStatusMarker';
(SettingsStatusMarker as InlineLevel).inlineLevel = true;

/**
 * The short visible word an `attention` or a `down` marker carries, in its tone. Hidden from assistive
 * technology, the middle dot too: the marker's label already says it. In a
 * rail's row a long one takes a second line; in the strip it stays on one.
 */
export function SettingsStatusWord({
  text,
  testId,
  separated = false,
  tone = 'warning',
}: SettingsStatusWordProps): React.JSX.Element {
  const style = statusWordStyle(useUiTheme(), tone);
  const word = (
    <Text
      aria-hidden
      numberOfLines={separated ? 1 : 2}
      testID={testId}
      style={separated ? style : [style, { maxWidth: '100%' }]}
    >
      {text}
    </Text>
  );
  if (!separated) return word;
  return (
    <View aria-hidden style={[ROW, { gap: STATUS_WORD.separatorGap }]}>
      <Text style={style}>{STATUS_WORD.separator}</Text>
      {word}
    </View>
  );
}

SettingsStatusWord.displayName = 'SettingsStatusWord';
