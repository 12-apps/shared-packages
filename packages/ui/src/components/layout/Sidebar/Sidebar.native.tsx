import * as React from 'react';
import { Animated, Easing, View, type ScrollView, type ViewStyle } from 'react-native';

import type { SidebarVariant } from './Sidebar.base';
import {
  contentEdge,
  GLASS_PAPER,
  isFraction,
  SIDEBAR_FLOATING,
  SIDEBAR_GLASS,
  SIDEBAR_NATIVE_THEME,
  SIDEBAR_PADDING,
  sidebarWidth,
} from './Sidebar.metrics';
import type { SidebarContentProps, SidebarFooterProps, SidebarHeaderProps, SidebarProps } from './Sidebar.types.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { useReducedMotion } from '../../../platform/reduced-motion.native';
import { FieldScrollView } from '../../../platform/scroll-scope.native';
import { OverlayScope } from '../../../platform/overlay-scope.native';
import { OnPage } from '../../../platform/on-page.native';
import { resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { alpha } from '../../../tokens/color';
import { BLACK, drop } from '../../../tokens/shadow';
import type { UiTheme } from '../../../tokens/theme';
import { inText } from '../../typography/Text/in-text.native';

const FULL_HEIGHT: ViewStyle = { height: '100%' };

/** The look and the placement of a variant. `floating` takes its height from `top` and `bottom`. */
function variantStyle(theme: UiTheme, variant: SidebarVariant, position: 'left' | 'right'): ViewStyle {
  const { palette } = theme;
  switch (variant) {
    case 'floating': {
      const inset = theme.spacing(SIDEBAR_FLOATING.inset);
      return {
        position: 'absolute',
        top: inset,
        bottom: inset,
        [position]: inset,
        backgroundColor: palette.background.paper,
        borderRadius: theme.spacing(SIDEBAR_FLOATING.radius),
        boxShadow: SIDEBAR_NATIVE_THEME.floatingShadow,
        zIndex: theme.zIndex.drawer,
      };
    }
    case 'glass': {
      const { shadow } = SIDEBAR_GLASS;
      return {
        ...FULL_HEIGHT,
        backgroundColor: alpha(palette.background.paper, SIDEBAR_GLASS.backgroundAlpha),
        borderWidth: 1,
        borderColor: alpha(palette.primary.main, SIDEBAR_GLASS.borderAlpha),
        boxShadow: drop(shadow.offsetY, shadow.blurRadius, alpha(BLACK, shadow.alpha)),
      };
    }
    case 'collapsible':
      return FULL_HEIGHT;
    default: {
      const edge = contentEdge(position);
      return {
        ...FULL_HEIGHT,
        backgroundColor: palette.background.paper,
        [`border${edge}Width`]: 1,
        [`border${edge}Color`]: palette.divider,
      };
    }
  }
}

/**
 * The width to draw: a percentage for a fraction, else px, which glide from the
 * last width when `glides`. A fraction has no px to glide to or from, so it jumps.
 * At 0, once it is there, it draws no box: one that is only clipped keeps its
 * links in reach of Tab and of a screen reader.
 */
function useWidth(target: number, glides: boolean): Animated.WithAnimatedObject<ViewStyle> {
  const drawn = React.useRef(new Animated.Value(target)).current;
  const last = React.useRef(target);
  const [reached, setReached] = React.useState(target);
  React.useLayoutEffect(() => {
    const from = last.current;
    last.current = target;
    if (!glides || from === target || isFraction(from) || isFraction(target)) {
      drawn.setValue(target);
      setReached(target);
      return undefined;
    }
    const timing = Animated.timing(drawn, {
      toValue: target,
      duration: SIDEBAR_NATIVE_THEME.ms,
      easing: Easing.bezier(...SIDEBAR_NATIVE_THEME.easing),
      // A width is laid out, which the native driver cannot do.
      useNativeDriver: false,
    });
    // On its way out of 0 it is drawn at once, and on its way to 0 until it arrives.
    if (target !== 0) setReached(target);
    timing.start(({ finished }) => {
      if (finished) setReached(target);
    });
    return () => timing.stop();
  }, [target, glides, drawn]);

  if (target === 0 && reached === 0) return { width: 0, display: 'none' };
  return { width: isFraction(target) ? `${target * 100}%` : drawn };
}

/** The native `Sidebar`: the web's four looks, as tall as its parent instead of the window. */
export const Sidebar = React.forwardRef<View, SidebarProps>(function Sidebar(
  { children, variant = 'fixed', open = true, width, collapsedWidth, position = 'left', style, ...rest },
  ref,
) {
  const theme = useUiTheme();
  const still = useReducedMotion();
  const widthStyle = useWidth(sidebarWidth(variant, open, width, collapsedWidth), variant === 'collapsible' && !still);

  return (
    <Animated.View
      ref={ref}
      {...withoutTestIdProps(rest)}
      testID={resolveTestId(rest, 'sidebar')}
      style={[{ overflow: 'hidden' }, variantStyle(theme, variant, position), widthStyle, style]}
    >
      <OverlayScope when={variant === 'floating'} inPage>
        <OnPage off={variant === 'collapsible' || variant === 'glass'} paper={variant === 'glass' ? GLASS_PAPER : undefined}>{inText(children)}</OnPage>
      </OverlayScope>
    </Animated.View>
  );
});

Sidebar.displayName = 'Sidebar';
// `floating` is placed over the page, out of its lines; the others stand in it.
(Sidebar as InlineLevel).inlineLevel = ({ variant }) => variant === 'floating';

export const SidebarHeader = React.forwardRef<View, SidebarHeaderProps>(function SidebarHeader(
  { children, style, ...rest },
  ref,
) {
  const theme = useUiTheme();
  return (
    <View
      ref={ref}
      {...withoutTestIdProps(rest)}
      testID={resolveTestId(rest, 'sidebar-header')}
      style={[
        {
          padding: theme.spacing(SIDEBAR_PADDING),
          borderBottomWidth: 1,
          borderBottomColor: theme.palette.divider,
          overflow: 'hidden',
        },
        style,
      ]}
    >
      {inText(children)}
    </View>
  );
});

SidebarHeader.displayName = 'SidebarHeader';
(SidebarHeader as InlineLevel).inlineLevel = false;

/**
 * The part that scrolls. A `ScrollView` grows and shrinks and a `View` does
 * neither, so it takes the room the header and the footer leave.
 */
export const SidebarContent = React.forwardRef<ScrollView, SidebarContentProps>(function SidebarContent(
  { children, style, ...rest },
  ref,
) {
  return (
    <FieldScrollView
      ref={ref}
      {...withoutTestIdProps(rest)}
      testID={resolveTestId(rest, 'sidebar-content')}
      style={style}
    >
      {inText(children)}
    </FieldScrollView>
  );
});

SidebarContent.displayName = 'SidebarContent';
(SidebarContent as InlineLevel).inlineLevel = false;

export const SidebarFooter = React.forwardRef<View, SidebarFooterProps>(function SidebarFooter(
  { children, style, ...rest },
  ref,
) {
  const theme = useUiTheme();
  return (
    <View
      ref={ref}
      {...withoutTestIdProps(rest)}
      testID={resolveTestId(rest, 'sidebar-footer')}
      style={[
        {
          padding: theme.spacing(SIDEBAR_PADDING),
          borderTopWidth: 1,
          borderTopColor: theme.palette.divider,
        },
        style,
      ]}
    >
      {inText(children)}
    </View>
  );
});

SidebarFooter.displayName = 'SidebarFooter';
(SidebarFooter as InlineLevel).inlineLevel = false;
