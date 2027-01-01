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
import { cardGround, loadingOpacity, resolveCardProps } from './Card.helpers';
import { cardLook, type CardLook } from './Card.look.native';
import { CARD_LOADING, CARD_PULSE } from './Card.metrics';
import { CardInkContext } from './CardParts.native';
import type { CardProps } from './Card.types.native';
import { GridCellContext, useGridPlace } from '../../../platform/grid-place.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { OnPage } from '../../../platform/on-page.native';
import { PulseRing } from '../../../platform/pulse-ring.native';
import type { NoPressRuled } from '../../../platform/takes-no-press';
import { childTestId, resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../tokens/mui-type';
import { paintedBy } from '../../../tokens/page-around';
import { roleMark } from '../../../tokens/role-paint';
import type { UiTheme } from '../../../tokens/theme';
import { markHere } from '../../../tokens/words-on-fill';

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
  roleMark(theme, theme.palette[accent === 'error' ? 'danger' : accent]);

/**
 * The accent card's look (`Card.accent.ts`) over the variant's, as the web
 * writes it: the divider border, the accent edge, the corner, the padding, the
 * ground, and no shadow. `error` is the palette's `danger` slot here, MUI's
 * `error` on the web: the same colour under the two names.
 *
 * `side: 'all'` draws one ring in the accent's colour at
 * `CARD_ACCENT.ringWidth`; `dashed` dashes the border in `text.secondary` (the
 * ring in the accent's colour). With neither, the object is the one FUT-7008
 * wrote, key for key.
 *
 * A dashed START-side card keeps its border uniform (1px all round, one
 * colour): iOS and Android draw a dashed border only when every side has the
 * same width and colour, and fall back to solid otherwise. Its solid start
 * edge is a strip of its own ({@link accentEdgeStripLook}), and the start
 * padding grows by the edge's extra width, so the content sits where it does
 * on the web.
 */
export function accentCardLook(
  theme: UiTheme,
  accent: CardAccent,
  surface: CardSurface = 'paper',
  options: CardAccentOptions = {},
): ViewStyle {
  const { side = 'start', dashed = false } = options;
  const colour = accentColour(theme, accent);
  const border = accentBorder(theme, colour, side, dashed);
  const stripped = side === 'start' && dashed;
  return {
    ...border,
    borderRadius: theme.radius.md * CARD_ACCENT.radiusFactor,
    paddingVertical: theme.spacing(CARD_ACCENT.paddingY),
    paddingHorizontal: theme.spacing(CARD_ACCENT.paddingX),
    ...(stripped
      ? { paddingLeft: theme.spacing(CARD_ACCENT.paddingX) + CARD_ACCENT.edgeWidth - CARD_ACCENT.borderWidth }
      : null),
    backgroundColor: surface === 'transparent' ? 'transparent' : theme.palette.background.paper,
    boxShadow: [],
    overflow: 'visible',
  };
}

/** The border an accent card draws on its own view (see {@link accentCardLook}). */
function accentBorder(theme: UiTheme, colour: string, side: CardAccentSide, dashed: boolean): ViewStyle {
  if (side === 'all') {
    return { borderWidth: CARD_ACCENT.ringWidth, borderStyle: dashed ? 'dashed' : 'solid', borderColor: colour };
  }
  if (dashed) {
    // Uniform, so a device dashes it; the edge is the strip.
    return { borderWidth: CARD_ACCENT.borderWidth, borderStyle: 'dashed', borderColor: theme.palette.text.secondary };
  }
  return {
    borderWidth: CARD_ACCENT.borderWidth,
    borderStyle: 'solid',
    borderColor: theme.palette.divider,
    borderLeftWidth: CARD_ACCENT.edgeWidth,
    borderLeftColor: colour,
  };
}

/**
 * The solid start edge of a DASHED start-side accent card: a strip laid over
 * the card's own 1px border on the start side, `CARD_ACCENT.edgeWidth` wide,
 * in the accent's colour, rounded with the card's start corners. `null` when
 * the card draws its edge as a border (not dashed) or has none (`side="all"`).
 */
export function accentEdgeStripLook(theme: UiTheme, accent: CardAccent, options: CardAccentOptions = {}): ViewStyle | null {
  const { side = 'start', dashed = false } = options;
  if (side !== 'start' || !dashed) return null;
  const radius = theme.radius.md * CARD_ACCENT.radiusFactor;
  return {
    position: 'absolute',
    top: -CARD_ACCENT.borderWidth,
    bottom: -CARD_ACCENT.borderWidth,
    left: -CARD_ACCENT.borderWidth,
    width: CARD_ACCENT.edgeWidth,
    backgroundColor: accentColour(theme, accent),
    borderTopLeftRadius: radius,
    borderBottomLeftRadius: radius,
    pointerEvents: 'none',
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

/** The one colour a `halo` gives the card's border and an accent's edge; no `halo`, none. */
const haloEdge = (theme: UiTheme, halo: CardProps['halo']): ViewStyle | null => {
  if (!halo) return null;
  const edge = markHere(theme, theme.palette[halo.color]);
  return { borderColor: edge, borderLeftColor: edge };
};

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

interface CardAccentArgs {
  accent?: CardAccent;
  accentSide?: CardAccentSide;
  dashed?: boolean;
  surface?: CardSurface;
  overflow?: CardProps['overflow'];
  halo?: CardProps['halo'];
}

/** What the accent (or a plain dashed border) lays over the variant, and the dashed start edge's strip. */
function accentLooks(theme: UiTheme, { accent, accentSide, dashed, surface, overflow, halo }: CardAccentArgs): {
  over: ViewStyle;
  strip: ViewStyle | null;
} {
  const open: ViewStyle | null = overflow ? { overflow } : null;
  const edge = haloEdge(theme, halo);
  if (!accent) return { over: { ...(dashed ? dashedCardLook(theme) : null), ...open, ...edge }, strip: null };
  const options = { side: accentSide, dashed };
  const strip = accentEdgeStripLook(theme, accent, options);
  return {
    over: { ...accentCardLook(theme, accent, surface, options), ...open, ...edge },
    strip: strip && edge ? { ...strip, backgroundColor: edge.borderColor } : strip,
  };
}

interface CardBodyProps {
  theme: UiTheme;
  look: CardLook;
  ground: ReturnType<typeof cardGround>;
  strip: ViewStyle | null;
  /** The `halo` around the card, drawn. */
  ring: React.ReactNode;
  pulse: boolean;
  loading: boolean;
  idFor: (suffix: string) => string;
  children: React.ReactNode;
}

/**
 * What a card holds: the dashed start edge's strip, the halo, the pulse ring, the
 * spinner and the children. The ink goes to the SLOTS through context and to
 * bare text children directly: on the web one `color` on the card covers both,
 * because CSS inherits and React Native does not.
 */
function CardBody({ theme, look, ground, strip, ring, pulse, loading, idFor, children }: CardBodyProps): React.JSX.Element {
  return (
    <CardInkContext.Provider value={look.ink}>
      {strip ? <View style={strip} testID={idFor('accent-edge')} /> : null}
      {ring}
      {pulse ? (
        <PulseRing
          color={markHere(theme, theme.palette.primary)}
          radius={look.radius}
          spread={CARD_PULSE.spread}
          durationMs={CARD_PULSE.durationMs}
          fadeAt={CARD_PULSE.fadeAt}
          opacity={CARD_PULSE.alpha}
          testID={idFor('pulse')}
        />
      ) : null}
      {loading ? <Spinner color={markHere(paintedBy(theme, ground), theme.palette.primary)} testID={idFor('loading')} /> : null}
      <OnPage {...ground}>{renderTextChildren(children, { ...muiTypeStyle(theme, 'body1'), color: look.ink })}</OnPage>
    </CardInkContext.Provider>
  );
}

export const Card = React.forwardRef<View, CardProps>((rawProps, ref) => {
  const resolved = resolveCardProps(rawProps);
  const { children, loading, pulse, onClick, onPress, onFocus, onBlur, ...others } = resolved;
  const theme = useUiTheme();
  // A device paints the gradient's first stop alone.
  const ground = cardGround(resolved, theme, theme.mode, [theme.palette.primary.main]);
  // Words with no ink of their own take the card's: the page's on its paper.
  const look = cardLook(paintedBy(theme, ground), { ...resolved, section: ground.layers?.[0], faded: loading ? loadingOpacity(theme, ground) : 1 });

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
    accent, accentSide, dashed, surface, overflow, halo, as: _as, // `as` is the web's element; a device draws a `View` whatever it is.
    ...viewProps
  } = rest;
  const { over: accentLook, strip } = accentLooks(theme, { accent, accentSide, dashed, surface, overflow, halo });

  // A loading card is inert: no handler fires and pointer events are off, so a
  // half-rendered card cannot be pressed through. Same rule as the web.
  const idle = !loading;
  const handlePress = (event: GestureResponderEvent): void => {
    onClick?.(event);
    onPress?.(event);
  };

  const ring = halo?.ring?.({ style: StyleSheet.flatten<ViewStyle>([look.container, accentLook, style]), testID: idFor('halo') });
  const body = (
    <CardBody theme={theme} look={look} ground={ground} strip={strip} ring={ring} pulse={pulse} loading={loading} idFor={idFor}>
      {children}
    </CardBody>
  );

  const shared = { testID, onFocus: idle ? onFocus : undefined, onBlur: idle ? onBlur : undefined };
  // Its column among the cards of one component; its height stays its own.
  const place = useGridPlace(ref, { style, fill: false });
  const held = <GridCellContext.Provider value={place.inside}>{body}</GridCellContext.Provider>;

  if (!interactive && !onClick && !onPress) {
    return (
      <View ref={place.ref} style={[look.container, accentLook, place.look]} {...shared} {...viewProps}>
        {held}
      </View>
    );
  }

  const container = ({ pressed }: PressableStateCallbackType): StyleProp<ViewStyle> => [
    look.container,
    pressed && idle ? look.pressed : null,
    accentLook,
    place.look,
  ];

  return (
    <Pressable ref={place.ref} style={container} onPress={idle ? handlePress : undefined} {...shared} {...viewProps}>
      {held}
    </Pressable>
  );
});

/** A loading card is inert: a tap handler it was given is not called. */
(Card as NoPressRuled<CardProps>).takesNoPressWith = ({ loading, onClick, onPress }) =>
  Boolean(loading && (onClick || onPress));
Card.displayName = 'Card';
(Card as InlineLevel).inlineLevel = false;

const styles = StyleSheet.create({
  spinner: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'none',
  },
});
