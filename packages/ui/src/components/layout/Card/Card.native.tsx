import * as React from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type PressableStateCallbackType,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { CARD_ACCENT } from './Card.accent.metrics';
import type { CardAccent, CardAccentSide, CardSurface } from './Card.accent';
import { resolveCardProps } from './Card.helpers';
import { cardLook } from './Card.look.native';
import { CARD_LOADING, CARD_PULSE } from './Card.metrics';
import { CardInkContext } from './CardParts.native';
import type { CardProps } from './Card.types.native';
import { PulseRing } from '../../../platform/pulse-ring.native';
import { childTestId, resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';

// The shared stories import all five names from `./Card`, which resolves here
// under Metro and in the native Storybook; the slots live in their own file to
// keep this one about the envelope, and are re-exported so that import works.
export { CardActions, CardContent, CardHeader, CardMedia } from './CardParts.native';

/** How an accent card draws its colour, and whether its border is dashed. */
export interface CardAccentOptions {
  side?: CardAccentSide;
  dashed?: boolean;
}

/** The palette slot an accent paints with: `error` is `danger` here, MUI's `error` on the web. */
const accentColour = (theme: UiTheme, accent: CardAccent): string =>
  theme.palette[accent === 'error' ? 'danger' : accent].main;

/**
 * The accent card's look (`Card.accent.ts`) over the variant's, as the web
 * writes it: the divider border, the accent edge, the corner, the padding, the
 * ground, and no shadow. `error` is the palette's `danger` slot here, MUI's
 * `error` on the web: the same colour under the two names.
 *
 * `side: 'all'` draws one ring in the accent's colour at
 * `CARD_ACCENT.ringWidth`; `dashed` dashes the border in `text.secondary` (the
 * ring in the accent's colour). React Native has one `borderStyle` per view,
 * so a dashed start-side card dashes its edge too (NATIVE-NOTES.md). With
 * neither, the object is the one FUT-7008 wrote, key for key.
 */
export function accentCardLook(
  theme: UiTheme,
  accent: CardAccent,
  surface: CardSurface = 'paper',
  options: CardAccentOptions = {},
): ViewStyle {
  const { side = 'start', dashed = false } = options;
  const colour = accentColour(theme, accent);
  const border: ViewStyle =
    side === 'all'
      ? { borderWidth: CARD_ACCENT.ringWidth, borderStyle: dashed ? 'dashed' : 'solid', borderColor: colour }
      : {
          borderWidth: CARD_ACCENT.borderWidth,
          borderStyle: dashed ? 'dashed' : 'solid',
          borderColor: dashed ? theme.palette.text.secondary : theme.palette.divider,
          borderLeftWidth: CARD_ACCENT.edgeWidth,
          borderLeftColor: colour,
        };
  return {
    ...border,
    borderRadius: theme.radius.md * CARD_ACCENT.radiusFactor,
    paddingVertical: theme.spacing(CARD_ACCENT.paddingY),
    paddingHorizontal: theme.spacing(CARD_ACCENT.paddingX),
    backgroundColor: surface === 'transparent' ? 'transparent' : theme.palette.background.paper,
    boxShadow: [],
    overflow: 'visible',
  };
}

/** A plain card's dashed border, as the web draws it: 1px, dashed, `text.secondary`. */
export function dashedCardLook(theme: UiTheme): ViewStyle {
  return {
    borderWidth: CARD_ACCENT.borderWidth,
    borderStyle: 'dashed',
    borderColor: theme.palette.text.secondary,
  };
}

/** The spinner a loading card centres over itself; `role` comes from `ActivityIndicator`. */
function Spinner({ color, testID }: { color: string; testID: string }): React.JSX.Element {
  return (
    <View testID={testID} style={[styles.spinner, { zIndex: CARD_LOADING.spinnerZIndex }]}>
      <ActivityIndicator
        size={Platform.OS === 'ios' ? 'large' : CARD_LOADING.spinnerSize}
        color={color}
      />
    </View>
  );
}

export const Card = React.forwardRef<View, CardProps>((rawProps, ref) => {
  const resolved = resolveCardProps(rawProps);
  const { children, loading, pulse, onClick, onPress, onFocus, onBlur, ...others } = resolved;
  const theme = useUiTheme();
  const look = cardLook(theme, resolved);

  const testID = resolveTestId(others, 'card');
  const idFor = (suffix: string): string => childTestId(others, suffix, 'card');
  const rest = withoutTestIdProps(others);
  // Consumed by `cardLook`, or reserved and painting nothing; none is a `View` prop.
  const {
    variant: _variant,
    interactive,
    glow: _glow,
    borderRadius: _borderRadius,
    style,
    expandable: _expandable,
    expanded: _expanded,
    onExpandToggle: _onExpandToggle,
    entranceAnimation: _entranceAnimation,
    animationDelay: _animationDelay,
    skeleton: _skeleton,
    hoverScale: _hoverScale,
    accent, accentSide, dashed, surface, as: _as, // `as` is the web's element; a device draws a `View` whatever it is.
    ...viewProps
  } = rest;
  const accentLook = accent
    ? accentCardLook(theme, accent, surface, { side: accentSide, dashed })
    : dashed ? dashedCardLook(theme) : null;

  // A loading card is inert: no handler fires and pointer events are off, so a
  // half-rendered card cannot be pressed through. Same rule as the web.
  const idle = !loading;
  const handlePress = (event: GestureResponderEvent): void => {
    onClick?.(event);
    onPress?.(event);
  };

  // The ink goes to the SLOTS through context and to bare text children
  // directly: on the web one `color` on the card covers both, because CSS
  // inherits and React Native does not.
  const body = (
    <CardInkContext.Provider value={look.ink}>
      {pulse ? (
        <PulseRing
          color={theme.palette.primary.main}
          radius={look.radius}
          spread={CARD_PULSE.spread}
          durationMs={CARD_PULSE.durationMs}
          fadeAt={CARD_PULSE.fadeAt}
          opacity={CARD_PULSE.alpha}
          testID={idFor('pulse')}
        />
      ) : null}
      {loading ? <Spinner color={theme.palette.primary.main} testID={idFor('loading')} /> : null}
      {renderTextChildren(children, { ...muiTypeStyle(theme, 'body1'), color: look.ink })}
    </CardInkContext.Provider>
  );

  const shared = { testID, onFocus: idle ? onFocus : undefined, onBlur: idle ? onBlur : undefined };

  if (!interactive && !onClick && !onPress) {
    return (
      <View ref={ref} style={[look.container, accentLook, style]} {...shared} {...viewProps}>
        {body}
      </View>
    );
  }

  const container = ({ pressed }: PressableStateCallbackType): StyleProp<ViewStyle> => [
    look.container,
    pressed && idle ? look.pressed : null,
    accentLook,
    style,
  ];

  return (
    <Pressable ref={ref} style={container} onPress={idle ? handlePress : undefined} {...shared} {...viewProps}>
      {body}
    </Pressable>
  );
});

Card.displayName = 'Card';

const styles = StyleSheet.create({
  spinner: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'none',
  },
});
