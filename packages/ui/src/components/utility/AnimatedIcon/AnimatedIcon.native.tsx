import * as React from 'react';
import { Animated, Pressable, StyleSheet, type TextStyle, View, type ViewStyle } from 'react-native';
import Svg from 'react-native-svg';

import { ANIMATED_ICON_DEFAULTS, defaultGlyphColor, metallicGreys, surfaceMotion, type AnimatedIconBaseProps } from './AnimatedIcon.base';
import { GlyphOutline, Glow, PaperDisc, Ripple, Surface } from './AnimatedIcon.layers.native';
import {
  ANIMATED_ICON_KEYFRAMES,
  ANIMATED_ICON_SHADOWS,
  ANIMATED_ICON_SIZES,
  FIFTHS,
  GLASS,
  GRADIENT,
  HOLOGRAPHIC,
  METALLIC,
  MS_PER_SECOND,
  SURFACE_MOTIONS,
  type Keyframes,
} from './AnimatedIcon.metrics';
import { moves, opacityOf, radiusOf, transformOf, useKeyframeRun } from './AnimatedIcon.motion.native';
import type { AnimatedIconProps } from './AnimatedIcon.types.native';
import { EN_US_UI_LABELS } from '../../../en-US.labels';
import { Icon } from '../../../icons/Icon.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { useReducedMotion } from '../../../platform/reduced-motion.native';
import { tapReach } from '../../../platform/tap-reach';
import { resolveTestId } from '../../../platform/test-id';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { alpha } from '../../../tokens/color';
import type { UiTheme } from '../../../tokens/theme';

type Flags = Required<Pick<AnimatedIconBaseProps, keyof typeof ANIMATED_ICON_DEFAULTS>>;

type Typed = { muiName?: string; type?: Typed; render?: Typed } | null | undefined;

/** An MUI icon: `muiName` sits on the render inside `memo(forwardRef(...))`, as `createSvgIcon` ships it. */
const isMuiIcon = (type: unknown): boolean => {
  const t = type as Typed;
  return [t, t?.render, t?.type, t?.type?.render].some((each) => each?.muiName === 'SvgIcon');
};

/**
 * The glyph at the icon's glyph edge, as the web's `& svg` rule draws it: the
 * house `Icon` sized and in the icon's colour unless it has its own; an SVG or
 * MUI glyph sized, its `currentColor` the icon's colour unless it has its own;
 * text and anything else as given, in the colour.
 */
function glyph(children: React.ReactNode, edge: number, color: string): React.ReactNode {
  if (React.isValidElement<{ color?: string; size?: unknown }>(children) && children.type === Icon) {
    return React.cloneElement(children, { size: edge, color: children.props.color ?? color });
  }
  if (React.isValidElement<{ color?: string; style?: unknown }>(children) && children.type === Svg) {
    const own = StyleSheet.flatten(children.props.style as ViewStyle) ?? {};
    return React.cloneElement(children, { style: { ...own, width: edge, height: edge }, color: children.props.color ?? color });
  }
  if (React.isValidElement<{ style?: unknown }>(children) && isMuiIcon(children.type)) {
    const own = StyleSheet.flatten(children.props.style as ViewStyle) as (ViewStyle & { color?: string }) | undefined;
    return React.cloneElement(children, { style: { color, ...own, width: edge, height: edge } });
  }
  return renderTextChildren(children, { color } satisfies TextStyle);
}

/** The holographic face's stops, as the web's gradient names them (its `error` is the danger here). */
const holographicStops = ({ palette }: UiTheme): string[] => [palette.primary.main, palette.secondary.main, palette.danger.main, palette.warning.main, palette.primary.main];

/** The glyph's default ink. The holographic face sits behind the glyph here, not clipped to it as on the web. */
const glyphInk = (flags: Flags, theme: UiTheme): string =>
  defaultGlyphColor(flags, theme, flags.holographic ? { stops: holographicStops(theme), opacity: HOLOGRAPHIC.opacity } : undefined);

/**
 * What keeps the holographic wash's ground known when no opaque face (gradient,
 * metallic) lies under it: an opaque paper disc, or under glass, whose wash is
 * there to show the backdrop, a paper outline round the glyph instead.
 */
function holographicGround(flags: Pick<Flags, 'holographic' | 'gradient' | 'metallic' | 'glass'>): 'disc' | 'outline' | null {
  if (!flags.holographic || flags.gradient || flags.metallic) return null;
  return flags.glass ? 'outline' : 'disc';
}

/** The glyph in the colour it is given or its default ink, over a paper outline where its ground is not drawn. */
function inkedGlyph(children: React.ReactNode, edge: number, theme: UiTheme, flags: Flags, ownColor: string | undefined): React.ReactNode {
  if (ownColor) return glyph(children, edge, ownColor);
  const inked = glyph(children, edge, glyphInk(flags, theme));
  if (holographicGround(flags) !== 'outline') return inked;
  return (
    <>
      <GlyphOutline>{glyph(children, edge, theme.palette.background.paper)}</GlyphOutline>
      {inked}
    </>
  );
}

/** The surface treatments, in the order the web paints them: glass, metallic, gradient, holographic; the paper disc first of all. */
function surfaces(theme: UiTheme, flags: Flags, ring: number): React.ReactNode[] {
  const { palette } = theme;
  return [
    holographicGround(flags) === 'disc' && <PaperDisc key="paper" color={palette.background.paper} ring={ring} />,
    flags.glass && (
      <Surface key="glass" testID="animated-icon-glass" colors={[alpha(palette.background.paper, GLASS.washFrom), alpha(palette.background.paper, GLASS.washTo)]} offsets={[0, 1]} angle={GLASS.angle} span={GLASS.span} />
    ),
    flags.metallic && (
      <Surface key="metallic" testID="animated-icon-metallic" colors={metallicGreys(theme)} offsets={FIFTHS} angle={METALLIC.angle} span={METALLIC.span} />
    ),
    flags.gradient && (
      <Surface key="gradient" testID="animated-icon-gradient" colors={[palette.primary.main, palette.secondary.main]} offsets={[0, 1]} angle={GRADIENT.angle} span={GRADIENT.span} />
    ),
    flags.holographic && (
      <Surface
        key="holographic"
        testID="animated-icon-holographic"
        colors={holographicStops(theme)}
        offsets={FIFTHS}
        angle={HOLOGRAPHIC.angle}
        span={HOLOGRAPHIC.span}
        outset={HOLOGRAPHIC.outset}
        opacity={HOLOGRAPHIC.opacity}
      />
    ),
  ].filter(Boolean);
}

/** The ring's own look: its edge, corner, border and shadow. The metallic and glass shadows replace the chosen one, as on the web. */
function ringStyle(theme: UiTheme, flags: Flags, ring: number): ViewStyle {
  const shadow = flags.metallic ? METALLIC.shadows : flags.glass ? GLASS.shadows : flags.shadow === 'none' ? undefined : ANIMATED_ICON_SHADOWS[flags.shadow];
  return {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: ring / 2,
    ...(shadow && { boxShadow: [...shadow] }),
    ...(flags.glass && { borderWidth: GLASS.borderWidth, borderColor: alpha(theme.palette.divider, GLASS.borderOpacity) }),
  };
}

interface Motions {
  main: { keyframes: Keyframes | null; progress: Animated.Value; running: boolean };
  surface: { keyframes: Keyframes | null; progress: Animated.Value };
}

/**
 * What the two animations draw. Like two CSS animations on one element, the
 * surface's wins any property both move; a single lap that has ended draws nothing.
 */
function motionStyle({ main, surface }: Motions, ring: number) {
  const pick = (group: 'transform' | 'opacity' | 'radius') => {
    if (moves(surface.keyframes, group)) return { keyframes: surface.keyframes as Keyframes, progress: surface.progress };
    return main.running && moves(main.keyframes, group) ? { keyframes: main.keyframes as Keyframes, progress: main.progress } : null;
  };
  const [transform, opacity, radius] = [pick('transform'), pick('opacity'), pick('radius')];
  return {
    ...(transform && { transform: transformOf(transform.keyframes, transform.progress) }),
    ...(opacity && { opacity: opacityOf(opacity.keyframes, opacity.progress) }),
    ...(radius && { borderRadius: radiusOf(radius.keyframes, radius.progress, ring) }),
  };
}

/** The keyframes of the chosen motion; none for `none` or a name the web does not know. */
const framesOf = (variant: AnimatedIconBaseProps['variant']): Keyframes | null =>
  ANIMATED_ICON_KEYFRAMES[variant as keyof typeof ANIMATED_ICON_KEYFRAMES] ?? null;

/** The keyframes and lap of the surface's own motion, when a surface has one. */
function surfaceRun(flags: Flags): { keyframes: Keyframes | null; seconds: number } {
  const motion = surfaceMotion(flags);
  if (!motion) return { keyframes: null, seconds: 1 };
  return { keyframes: ANIMATED_ICON_KEYFRAMES[SURFACE_MOTIONS[motion].keyframes], seconds: SURFACE_MOTIONS[motion].seconds };
}

function useMotions(flags: Flags & Pick<AnimatedIconBaseProps, 'variant'>, moving: boolean): Motions {
  const mainFrames = framesOf(flags.variant);
  const own = surfaceRun(flags);
  // Both runs draw on the one ring view, and a view takes one driver: a value
  // on it moved to the native driver drags the other along, and its next
  // JavaScript lap then throws on a device. A corner radius only runs on
  // JavaScript, so a motion that moves it takes the surface's run along.
  const nativeDriver = !mainFrames?.tracks.radius;
  const main = useKeyframeRun(moving && mainFrames !== null, {
    restartOn: flags.variant,
    durationMs: flags.duration * (mainFrames?.scale ?? 1) * MS_PER_SECOND,
    delayMs: flags.delay * MS_PER_SECOND,
    loop: flags.loop,
    nativeDriver,
  });
  const surface = useKeyframeRun(moving && own.keyframes !== null, { durationMs: own.seconds * MS_PER_SECOND, loop: true, nativeDriver });
  return {
    main: { keyframes: mainFrames, ...main },
    surface: { keyframes: moving ? own.keyframes : null, progress: surface.progress },
  };
}

/**
 * How it answers a press and focus. Only a control is a Pressable: a pressable
 * icon is a button, reached by focus with a tab index as on the web, and its
 * press area reaches the 40px floor past a smaller ring. Anything else is an
 * image, never announced as a disabled control.
 */
function pressProps({ onPress, onClick, onFocus, onBlur, tabIndex }: AnimatedIconProps, ring: number) {
  const press = onPress ?? onClick;
  const focusable = tabIndex !== undefined && tabIndex >= 0;
  if (!press && !focusable) return null;
  return { role: press ? ('button' as const) : ('img' as const), onPress: press, focusable, onFocus, onBlur, hitSlop: press ? tapReach(ring) : undefined };
}

/**
 * The native `AnimatedIcon`: the web's keyframe motions and surface
 * treatments on React Native views. A person who asked for less motion sees
 * the icon at rest, with its surfaces and no ripple.
 */
export function AnimatedIcon(props: AnimatedIconProps): React.JSX.Element {
  const flags = { ...ANIMATED_ICON_DEFAULTS, ...stripUndefined(props) } as Flags & AnimatedIconProps;
  const { children, color: ownColor, glowColor, style } = props;
  const theme = useUiTheme();
  const moving = !useReducedMotion();
  const { ring, glyph: edge } = ANIMATED_ICON_SIZES[flags.size] ?? ANIMATED_ICON_SIZES.md;
  const color = ownColor || theme.palette.primary.main;
  const motions = useMotions(flags, moving);
  const durationMs = flags.duration * MS_PER_SECOND;
  const control = pressProps(props, ring);
  const shared = {
    'aria-label': props['aria-label'] || EN_US_UI_LABELS.animatedIcon.name(flags.variant),
    testID: resolveTestId(props),
    style: [{ width: ring, height: ring }, style],
  };
  const face = (
    <Animated.View style={[ringStyle(theme, flags, ring), motionStyle(motions, ring)]}>
      {flags.glow && <Glow color={glowColor || color} ring={ring} durationMs={durationMs} moving={moving} />}
      {surfaces(theme, flags, ring)}
      {/* Its own view, so it is drawn over the surfaces before it. */}
      <View style={styles.glyph}>{inkedGlyph(children, edge, theme, flags, ownColor)}</View>
      {flags.ripple && moving && <Ripple color={color} ring={ring} durationMs={durationMs} moving={moving} />}
    </Animated.View>
  );

  return control ? (
    <Pressable {...shared} {...control}>
      {face}
    </Pressable>
  ) : (
    <View role="img" {...shared}>
      {face}
    </View>
  );
}

const styles = StyleSheet.create({ glyph: { alignItems: 'center', justifyContent: 'center' } });

/** Props left `undefined` keep their defaults, as `withDefaults` keeps them on the web. */
function stripUndefined<T extends object>(props: T): Partial<T> {
  return Object.fromEntries(Object.entries(props).filter(([, value]) => value !== undefined)) as Partial<T>;
}

/** An `inline-flex` box on the web: it shares its line. */
(AnimatedIcon as InlineLevel).inlineLevel = true;
