import * as React from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, RadialGradient, Stop } from 'react-native-svg';

import { GLOW, RIPPLE } from './AnimatedIcon.metrics';
import { useKeyframeRun } from './AnimatedIcon.motion.native';
import { CSS_EASINGS } from '../../../platform/css-easing.native';
import { alpha } from '../../../tokens/color';

/** An SVG reference takes no colon, and `useId` writes them. */
const useSvgId = (prefix: string): string => `${prefix}${React.useId().replace(/[^a-zA-Z0-9]/g, '')}`;

/** A CSS `linear-gradient` angle as an SVG line, on a box `span` times the element's (its `background-size`). */
function line(angle: number, span: number) {
  const radians = (angle * Math.PI) / 180;
  const [dx, dy] = [Math.sin(radians), -Math.cos(radians)];
  const half = (Math.abs(dx) + Math.abs(dy)) / 2;
  const at = (sign: number) => ({ x: span * (0.5 + sign * dx * half), y: span * (0.5 + sign * dy * half) });
  const [from, to] = [at(-1), at(1)];
  return { x1: from.x, y1: from.y, x2: to.x, y2: to.y };
}

export interface SurfaceProps {
  colors: readonly string[];
  offsets: readonly number[];
  angle: number;
  span: number;
  /** Px past the ring on each side. */
  outset?: number;
  opacity?: number;
  testID: string;
}

/** A layer drawn over the icon that a touch passes through. */
const NO_TOUCH = { pointerEvents: 'none' } as const;

/** A gradient painted on the round surface, as the web's `background: linear-gradient(…)`. */
export function Surface({ colors, offsets, angle, span, outset = 0, opacity = 1, testID }: SurfaceProps): React.JSX.Element {
  const id = useSvgId('surface');
  return (
    <View testID={testID} style={[StyleSheet.absoluteFill, NO_TOUCH, { margin: -outset, opacity }]}>
      <Svg width="100%" height="100%" viewBox="0 0 2 2">
        <Defs>
          <LinearGradient id={id} {...line(angle, span)}>
            {colors.map((color, index) => (
              <Stop key={`${color}-${offsets[index]}`} offset={offsets[index]} stopColor={color} />
            ))}
          </LinearGradient>
        </Defs>
        <Circle cx={1} cy={1} r={1} fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/**
 * The opaque paper under a plain holographic face: the wash is drawn over a
 * ground the glyph's ink is picked for, not over whatever the screen puts
 * behind the icon. It is painted over the glow, so it covers the halo's centre.
 */
export function PaperDisc({ color, ring }: { color: string; ring: number }): React.JSX.Element {
  return <View testID="animated-icon-paper" style={[StyleSheet.absoluteFill, NO_TOUCH, { borderRadius: ring / 2, backgroundColor: color }]} />;
}

/** One px round the glyph, in the eight directions. */
const OUTLINE_STEPS = [-1, 0, 1].flatMap((x) => [-1, 0, 1].map((y) => [x, y] as const)).filter(([x, y]) => x !== 0 || y !== 0);

/**
 * The glyph drawn eight more times, one px off each way, in the colour it is
 * given: an outline the glyph's ink reads on whatever lies behind it. Hidden
 * from assistive tech: the glyph itself is announced once.
 */
export function GlyphOutline({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <View testID="animated-icon-glyph-outline" aria-hidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, NO_TOUCH]}>
      {OUTLINE_STEPS.map(([x, y]) => (
        <View key={`${x}:${y}`} style={[StyleSheet.absoluteFill, CENTRED, { transform: [{ translateX: x }, { translateY: y }] }]}>
          {children}
        </View>
      ))}
    </View>
  );
}

const CENTRED = { alignItems: 'center', justifyContent: 'center' } as const;

/**
 * The glow's `::before`: a radial halo of `color` past the ring, and the
 * `glowPulse` blur around it, drawn as a calm shadow and a wide one the lap
 * fades in and out (React Native cannot animate a shadow's blur).
 */
export function Glow({ color, ring, durationMs, moving }: { color: string; ring: number; durationMs: number; moving: boolean }) {
  const id = useSvgId('glow');
  const { progress } = useKeyframeRun(moving, { durationMs: durationMs * GLOW.durationScale, loop: true });
  const wide = progress.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 0], easing: CSS_EASINGS['ease-in-out'] });
  const box = { margin: -GLOW.outset, borderRadius: ring / 2 + GLOW.outset };
  return (
    <>
      <View style={[StyleSheet.absoluteFill, box, NO_TOUCH, { boxShadow: [{ offsetX: 0, offsetY: 0, blurRadius: GLOW.blur, color }] }]} />
      <Animated.View
        style={[StyleSheet.absoluteFill, box, NO_TOUCH, { opacity: wide, boxShadow: [{ offsetX: 0, offsetY: 0, blurRadius: GLOW.peakBlur, color }] }]}
      />
      <View testID="animated-icon-glow" style={[StyleSheet.absoluteFill, NO_TOUCH, { margin: -GLOW.outset }]}>
        <Svg width="100%" height="100%" viewBox="0 0 2 2">
          <Defs>
            <RadialGradient id={id} cx={1} cy={1} r={1} gradientUnits="userSpaceOnUse">
              <Stop offset={0} stopColor={alpha(color, GLOW.haloOpacity)} />
              <Stop offset={GLOW.haloEnd} stopColor={alpha(color, 0)} />
            </RadialGradient>
          </Defs>
          <Circle cx={1} cy={1} r={1} fill={`url(#${id})`} />
        </Svg>
      </View>
    </>
  );
}

/** The ripple's `::after`: a ring of `color` growing out of the icon and fading, every 1.5 durations. */
export function Ripple({ color, ring, durationMs, moving }: { color: string; ring: number; durationMs: number; moving: boolean }) {
  const { progress } = useKeyframeRun(moving, {
    durationMs: durationMs * RIPPLE.durationScale,
    loop: true,
    easing: CSS_EASINGS['ease-out'],
  });
  const look = moving
    ? { opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), transform: [{ scale: progress.interpolate({ inputRange: [0, 1], outputRange: [RIPPLE.from, RIPPLE.to] }) }] }
    : { opacity: 0 };
  return (
    <Animated.View
      testID="animated-icon-ripple"
      style={[StyleSheet.absoluteFill, NO_TOUCH, { borderRadius: ring / 2, borderWidth: RIPPLE.width, borderColor: color }, look]}
    />
  );
}
