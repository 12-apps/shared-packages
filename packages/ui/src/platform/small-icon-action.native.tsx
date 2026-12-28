import * as React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useFocusRing } from './focus-ring.native';
import { TAP_FLOOR_PX, tapReach } from './tap-reach';
import { Icon } from '../icons/Icon.native';
import type { IconGlyph } from '../icons/Icon.types';
import { useUiTheme } from '../provider/use-ui-theme.native';

/** MUI's `IconButton size="small"`: a 20 glyph in 5 of padding, a 30 round. */
export const SMALL_ICON_ACTION = { glyph: 20, padding: 5 } as const;
const ROUND = SMALL_ICON_ACTION.glyph + 2 * SMALL_ICON_ACTION.padding;

/**
 * How far each laid-out 40dp press box reaches past the drawn round, on each
 * side. The box is real layout, not `hitSlop`: react-native-web ignores
 * `hitSlop`, and a device clips it at the parent's bounds.
 */
export const SMALL_ICON_ACTION_REACH = tapReach(ROUND);

export interface SmallIconActionProps {
  glyph: IconGlyph;
  /** The button's name (the web's tooltip). */
  label: string;
  testID: string;
  onPress: () => void;
  /** The glyph's colour, which the caller picks for its tone and state. */
  ink: string;
  /** The round's ground at rest (a toggle that is on); without one, a press washes the round with `action.hover`. */
  ground?: string;
  /** A toggle says whether it is on; an action leaves it out. */
  pressed?: boolean;
  disabled?: boolean;
  /** The button itself, for focus to come back to. */
  actionRef?: React.Ref<View>;
}

/**
 * The native `IconButton size="small"` the editors' toolbars draw (ADR 0497:
 * one for both): the glyph in its round, inside a laid-out 40dp press box,
 * with the focus ring on the round.
 */
export function SmallIconAction(props: SmallIconActionProps): React.JSX.Element {
  const { glyph, label, testID, onPress, ink, ground, pressed, disabled = false, actionRef } = props;
  const theme = useUiTheme();
  const { focused, handlers } = useFocusRing();
  return (
    <Pressable
      {...handlers}
      ref={actionRef}
      role="button"
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      testID={testID}
      onPress={onPress}
      style={styles.pressBox}
    >
      {({ pressed: down }) => (
        <View
          style={[
            styles.round,
            { backgroundColor: ground ?? (down && !disabled ? theme.palette.action.hover : undefined) },
            { outlineColor: theme.palette.primary.main, outlineWidth: focused ? 2 : 0 },
          ]}
        >
          <Icon glyph={glyph} size={SMALL_ICON_ACTION.glyph} color={ink} />
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  /** The 40dp press box, laid out: neighbouring boxes touch and never overlap. A solid 0 outline keeps a browser's own focus ring off it: the ring is the round's. */
  pressBox: { width: TAP_FLOOR_PX, height: TAP_FLOOR_PX, alignItems: 'center', justifyContent: 'center', outlineStyle: 'solid', outlineWidth: 0 },
  /** The drawn round and its focus ring, as on the web. */
  round: { padding: SMALL_ICON_ACTION.padding, borderRadius: 9999, outlineStyle: 'solid', outlineOffset: 0 },
});
