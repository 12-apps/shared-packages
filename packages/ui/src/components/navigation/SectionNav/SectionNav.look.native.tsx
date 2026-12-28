import * as React from 'react';
import { ActivityIndicator, Platform, Text as RNText, View, type TextStyle, type ViewStyle } from 'react-native';

import type { SectionNavBadge } from './SectionNav.base';
import { shownCount } from './SectionNav.helpers';
import { FOCUS_RING_WIDTH, LABEL_LINE_HEIGHT, MAX_BADGE_COUNT, NOT_LIVE_ICON_OPACITY, QUIET_PILL } from './SectionNav.metrics';
import { Icon } from '../../../icons/Icon.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';
import { Badge } from '../../data-display/Badge/Badge.native';
import { BADGE_FONT_WEIGHT, BADGE_SIZES } from '../../data-display/Badge/Badge.metrics';

/** The bar's height is fixed, so its words grow with the reader's text size only as far as they fit. */
export const MAX_LABEL_SCALE = 1.3;

/** The sides of a quiet pill at its cap: a platform's own digits are wide, and the full sides would cover the badge beside it. */
const CAPPED_PILL_PADDING = 3;

/** What a press shows: there is no hover on a device to answer the finger. */
export const PRESSED_OPACITY = 0.7;

/** The type both labels are written in; `ink` and `weight` say the state. */
export function labelStyle(theme: UiTheme, ink: string, weight: number): TextStyle {
  const caption = muiTypeStyle(theme, 'caption');
  return {
    ...caption,
    lineHeight: caption.fontSize * LABEL_LINE_HEIGHT,
    fontWeight: `${weight}` as TextStyle['fontWeight'],
    color: ink,
    textAlign: 'center',
  };
}

/** The keyboard's ring, `offset` from the control's edge (negative: inside it). */
export function ringStyle(theme: UiTheme, focused: boolean, offset: number): ViewStyle {
  // The style too: a browser draws its own `auto` outline whatever the width.
  if (!focused) return { outlineStyle: 'solid', outlineWidth: 0 };
  return { outlineStyle: 'solid', outlineWidth: FOCUS_RING_WIDTH, outlineOffset: offset, outlineColor: theme.palette.primary.main };
}

interface NavIconProps {
  icon: React.ReactNode;
  loading: boolean;
  /** Disabled, dimmed or loading. */
  notLive: boolean;
  size: number;
  ink: string;
}

/**
 * The house `Icon` at the bar's size and in the slot's ink, unless it has a
 * colour of its own. React Native inherits neither, so any other icon is drawn
 * as the caller made it.
 */
function drawnIcon(icon: React.ReactNode, size: number, ink: string): React.ReactNode {
  if (!React.isValidElement<{ size?: number; color?: string }>(icon) || icon.type !== Icon) return icon;
  return React.cloneElement(icon, { size, color: icon.props.color ?? ink });
}

/** The icon, or the spinner that stands in for it: the same box, so the label under it does not move. */
export function NavIcon({ icon, loading, notLive, size, ink }: NavIconProps): React.JSX.Element {
  if (loading) {
    return (
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size={Platform.OS === 'ios' ? 'small' : size} color={ink} testID="section-nav-spinner" />
      </View>
    );
  }
  return <View style={{ opacity: notLive ? NOT_LIVE_ICON_OPACITY : 1 }}>{drawnIcon(icon, size, ink)}</View>;
}

interface CountedIconProps {
  /** The icon in its pill. */
  children: React.ReactNode;
  count: SectionNavBadge | undefined;
  quiet: number | undefined;
  testId: string;
}

/**
 * An icon with its count on the right shoulder and its quiet count on the left.
 * Neither is named here: a device reads the whole slot as one control, whose
 * own name carries both.
 */
export function CountedIcon({ children, count, quiet, testId }: CountedIconProps): React.JSX.Element {
  const shown = count === '!' ? count : shownCount(count);
  const quietShown = shownCount(quiet);
  const counted =
    shown === undefined ? (
      children
    ) : (
      <Badge content={shown} variant="count" color="warning" max={MAX_BADGE_COUNT} aria-live="off" testID={testId}>
        {children}
      </Badge>
    );
  return (
    <View>
      {counted}
      {quietShown === undefined ? null : <QuietPill count={quietShown} testId={`${testId}-quiet`} />}
    </View>
  );
}

/**
 * The quiet pill: the primary ink on the selected wash over paper, ringed in
 * paper. It starts INSIDE the icon's left edge: a 64-wide slot holds a 50-wide
 * pill, so an outward overhang would meet the neighbour's badge.
 */
function QuietPill({ count, testId }: { count: number; testId: string }): React.JSX.Element {
  const theme = useUiTheme();
  const step = BADGE_SIZES.md;
  const { ringWidth, insetLeft } = QUIET_PILL;
  const paper = theme.palette.background.paper;
  const capped = count > MAX_BADGE_COUNT;
  return (
    <View
      testID={testId}
      style={{
        position: 'absolute',
        top: -step.height / 2 - ringWidth,
        left: insetLeft - ringWidth,
        borderWidth: ringWidth,
        borderColor: paper,
        borderRadius: step.height / 2 + ringWidth,
        backgroundColor: paper,
      }}
    >
      <View
        style={{
          minWidth: step.minWidth,
          height: step.height,
          paddingHorizontal: capped ? CAPPED_PILL_PADDING : step.paddingHorizontal,
          borderRadius: step.height / 2,
          backgroundColor: theme.palette.action.selected,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <RNText
          numberOfLines={1}
          // The pill's height is fixed, and its number is in the slot's name.
          maxFontSizeMultiplier={1}
          style={{
            fontFamily: theme.typography.fontFamily,
            fontSize: step.fontSize,
            lineHeight: step.height,
            fontWeight: `${BADGE_FONT_WEIGHT}` as TextStyle['fontWeight'],
            color: theme.palette.text.primary,
          }}
        >
          {capped ? `${MAX_BADGE_COUNT}+` : count}
        </RNText>
      </View>
    </View>
  );
}
