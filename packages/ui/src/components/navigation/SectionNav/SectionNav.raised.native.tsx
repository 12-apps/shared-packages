import * as React from 'react';
import { Pressable, StyleSheet, Text as RNText, View } from 'react-native';

import type { SectionNavAction } from './SectionNav.base';
import { isDimmed } from './SectionNav.helpers';
import {
  FOCUS_RING_WIDTH,
  LABEL_GAP_UNITS,
  LABEL_WEIGHT,
  RAISED_ELEVATION,
  RAISED_SIDE_UNITS,
  sectionNavBarMetrics,
} from './SectionNav.metrics';
import { MAX_LABEL_SCALE, NavIcon, PRESSED_OPACITY, labelStyle, ringStyle } from './SectionNav.look.native';
import { useFocusRing } from '../../../platform/focus-ring.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import { dimmedInk } from '../../../tokens/dimmed-ink';
import { MUI_TYPE } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';

interface RaisedProps {
  action: SectionNavAction;
  testId: string;
  compact: boolean;
  /** The most the column may take of the bar, where the last slot's count needs the room. */
  cap?: number;
}

/** The raised button's paint: the primary fill lifted by a shadow, or a flat grey one that is not live. */
function raisedPaint(theme: UiTheme, notLive: boolean, dimmed: boolean) {
  const { action, primary, text } = theme.palette;
  // A dimmed button still answers a tap: its words hold the theme's contrast on the bar's paper.
  const caption = dimmed ? dimmedInk(theme) : text.disabled;
  return notLive
    ? { fill: action.disabledBackground, ink: text.disabled, caption, boxShadow: undefined }
    : { fill: primary.main, ink: primary.contrastText, caption: text.primary, boxShadow: ELEVATION_SHADOWS[RAISED_ELEVATION] };
}

/** The act's name under the button, for the eye: the button's own name already says it. */
function RaisedCaption({ label, ink, notLive }: { label: string; ink: string; notLive: boolean }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <RNText
      aria-hidden
      numberOfLines={1}
      maxFontSizeMultiplier={MAX_LABEL_SCALE}
      style={[
        labelStyle(theme, ink, notLive ? LABEL_WEIGHT.notLive : MUI_TYPE.caption.fontWeight),
        { maxWidth: '100%', marginTop: theme.spacing(LABEL_GAP_UNITS) },
      ]}
    >
      {label}
    </RNText>
  );
}

/**
 * The bar's one act: a round button half out of the bar, its label under it.
 *
 * The whole column is the target, from the top of the raised button to the foot
 * of the bar, and it lies inside the bar's own box: Android drops a touch that
 * lands outside the parent.
 */
export function SectionNavRaised({ action, testId, compact, cap }: RaisedProps): React.JSX.Element {
  const theme = useUiTheme();
  const { focused, handlers } = useFocusRing();
  const { label, icon, onSelect, loading = false, disabled = false, dimmed = false } = action;
  const { raisedSize, raisedIconSize } = sectionNavBarMetrics(compact);
  const notLive = disabled || loading || dimmed;
  const paint = raisedPaint(theme, notLive, isDimmed(action));
  return (
    <Pressable
      role="button"
      aria-label={label}
      // `undefined`, not `false`: on a device a `disabled` that is set overrides `aria-disabled`.
      disabled={disabled || undefined}
      aria-disabled={notLive}
      aria-busy={loading || undefined}
      onPress={loading ? undefined : () => onSelect()}
      {...handlers}
      testID={testId}
      style={({ pressed }) => [
        styles.column,
        cap === undefined ? undefined : { maxWidth: cap },
        // The disc carries the ring, so the browser draws none of its own round the column.
        ringStyle(theme, false, 0),
        { paddingHorizontal: theme.spacing(RAISED_SIDE_UNITS), opacity: pressed && !loading ? PRESSED_OPACITY : 1 },
      ]}
    >
      <View
        testID={`${testId}-disc`}
        style={[
          styles.disc,
          {
            width: raisedSize,
            height: raisedSize,
            borderRadius: raisedSize / 2,
            backgroundColor: paint.fill,
            boxShadow: paint.boxShadow,
          },
          // Outside the button: a primary ring inside its own fill cannot be seen.
          ringStyle(theme, focused, FOCUS_RING_WIDTH),
        ]}
      >
        <NavIcon icon={icon} loading={loading} notLive={notLive} size={raisedIconSize} ink={paint.ink} />
      </View>
      {compact ? null : <RaisedCaption label={label} ink={paint.caption} notLive={notLive} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // The bar passes a smaller cap where a count needs the room. This one leaves four slots 44 or more at 320 wide, however long the caption is. The 1 is the bar's hairline.
  column: { flexGrow: 0, flexShrink: 0, maxWidth: '40%', alignItems: 'center', paddingTop: 1 },
  disc: { alignItems: 'center', justifyContent: 'center' },
});
