import * as React from "react";
import { Animated, Easing, Platform, StyleSheet } from "react-native";

import { Box } from "../../layout/Box/index.native";
import type { BoxProps } from "../../layout/Box/index.native";
import { FADE_IN_SCALE } from "../Badge/Badge.metrics";
import { useEntrance } from "../../../platform/entrance.native";
import { useReducedMotion } from "../../../platform/reduced-motion.native";
import type { UiPaletteKey } from "../../../tokens/theme";

import type { CardEmphasis, CardState, CardSurfaceBaseProps, CardSurfaceColor, CardSurfaceVariant } from "./card-surface.base";
import { CARD_SURFACE } from "./card-surface.metrics";

/**
 * THE SURFACE, NATIVE: the same rules as `card-surface.ts`, drawn with `Box`'s
 * colour props (`bg`, `borderColor`), never a colour in `style`. Hover has no
 * touch meaning and is left out (NATIVE-NOTES.md).
 */

/** The palette slot a surface colour paints with: `error` is `danger` here, MUI's `error` on the web. */
export const surfacePaletteKey = (color: CardSurfaceColor): UiPaletteKey => (color === "error" ? "danger" : color);

type SurfaceBox = Pick<BoxProps, "bg" | "bordered" | "borderColor" | "borderWidth" | "opacity" | "grayscale">;

/**
 * The variant's chrome. Every variant keeps a 1px border so selecting a card
 * never moves what is inside it: the ones that draw none on the web keep it
 * `transparent`.
 */
function variantBox(variant: CardSurfaceVariant): SurfaceBox {
  if (variant === "ghost") return { bordered: true, borderColor: "transparent", borderWidth: 1, bg: "hover" };
  if (variant === "text") return { bordered: true, borderColor: "transparent", borderWidth: 1, bg: "transparent" };
  // `outline`, and `glass` without its blur and translucency (NATIVE-NOTES.md).
  return { bordered: true, borderColor: "divider", borderWidth: 1, bg: "paper" };
}

/**
 * The selected treatment: the border and the web's 1px inset ring in the
 * colour (two px where the variant draws a border, one where it draws none),
 * over `action.selected`.
 */
function selectedBox(variant: CardSurfaceVariant, color: CardSurfaceColor): SurfaceBox {
  const framed = variant === "outline" || variant === "glass";
  const width = (framed ? 1 : 0) + CARD_SURFACE.selectedRingWidth;
  return { bordered: true, borderColor: surfacePaletteKey(color), borderWidth: width as 1 | 2, bg: "selected" };
}

/** A voided record is still read; an inert one recedes and drains (`grayscale`, a no-op on a device). */
function stateBox(state: CardState): SurfaceBox {
  if (state === "cancelled") return { opacity: CARD_SURFACE.cancelledOpacity };
  if (state === "disabled") return { opacity: CARD_SURFACE.disabledOpacity, grayscale: true };
  return {};
}

/** The `Box` props a card's surface draws with: variant, then selection (gated on the capability), then state. */
export function cardSurfaceBox(
  props: Pick<CardSurfaceBaseProps, "variant" | "color" | "selected" | "state"> & { selectable: boolean },
): SurfaceBox {
  const { variant = "outline", color = "primary", selected = false, selectable, state = "default" } = props;
  return {
    ...variantBox(variant),
    ...(selectable && selected ? selectedBox(variant, color) : {}),
    ...stateBox(state),
  };
}

/** THE ACCENT BAR on the leading edge, for `attention` and `new`: no motion, never bleeds. */
export function AccentBar({ color, scale, testID }: { color: CardSurfaceColor; scale: number; testID?: string }): React.JSX.Element {
  return (
    <Box
      aria-hidden
      pointerEvents="none"
      position="absolute"
      left={0}
      top={0}
      bottom={0}
      width={CARD_SURFACE.accentBarWidth * scale}
      bg={surfacePaletteKey(color)}
      zIndex={1}
      testID={testID}
    />
  );
}

const nativeDriver = Platform.OS !== "web";

/**
 * THE ATTENTION RING: a stroke over the card's edge that grows a little and
 * fades, six beats and then still. Only the wrapper animates (opacity and
 * scale, on the native driver); the stroke's colour is `Box`'s. Nothing is
 * drawn for a person who asked the device for less motion.
 *
 * The scaled layer beats inside a clip of its own, the card's box and corner,
 * so the ring never draws past the card: a card that fills the page never
 * widens it (FUT-9035). The card itself stays unclipped, so what it draws
 * outside its edge on purpose (the list row's drop line) is kept.
 */
export function AttentionRing({
  color,
  radius,
  testID,
}: {
  color: CardSurfaceColor;
  radius: number;
  testID?: string;
}): React.JSX.Element | null {
  const reduced = useReducedMotion();
  const progress = useRingBeats(!reduced);
  if (reduced) return null;
  const { ringFadeAt, ringOpacity, ringScale } = CARD_SURFACE;
  const opacity = progress.interpolate({ inputRange: [0, ringFadeAt, 1], outputRange: [ringOpacity, 0, 0] });
  const grow = progress.interpolate({ inputRange: [0, ringFadeAt, 1], outputRange: [1, ringScale, ringScale] });
  return (
    <Box
      aria-hidden
      pointerEvents="none"
      position="absolute"
      inset={0}
      overflow="hidden"
      radius={radius}
      testID={testID == null ? undefined : `${testID}-clip`}
    >
      <Animated.View testID={testID} style={{ ...StyleSheet.absoluteFill, opacity, transform: [{ scale: grow }] }}>
        <Box
          flex={1}
          bordered
          borderColor={surfacePaletteKey(color)}
          borderWidth={CARD_SURFACE.ringWidth}
          radius={radius}
        />
      </Animated.View>
    </Box>
  );
}

/** Six beats of 0 to 1, then still at 1 (the ring's end: gone). */
function useRingBeats(running: boolean): Animated.Value {
  const progress = React.useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    if (!running) return undefined;
    const beat = Animated.timing(progress, {
      toValue: 1,
      duration: CARD_SURFACE.ringDurationMs,
      easing: Easing.out(Easing.ease),
      useNativeDriver: nativeDriver,
    });
    const beats = Animated.loop(beat, { iterations: CARD_SURFACE.ringBeats });
    beats.start();
    return () => beats.stop();
  }, [running, progress]);
  return progress;
}

/**
 * THE `new` ARRIVAL: one fade-in from the Badge's start size, at the card's
 * own duration; at rest (and under reduced motion) opacity 1 and scale 1.
 *
 * It grows up to the card's own size and never past it: the Badge's overshoot
 * would draw a card that fills the page wider than the page (FUT-9035), and
 * a clip around the card would cut the drop line it draws outside its edge.
 */
export function useArrival(emphasis: CardEmphasis | undefined): { opacity: Animated.AnimatedInterpolation<number>; transform: { scale: Animated.AnimatedInterpolation<number> }[] } {
  const progress = useEntrance(emphasis === "new", { durationMs: CARD_SURFACE.arrivalMs });
  return {
    opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0, 1] }),
    transform: [
      { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [FADE_IN_SCALE.from, 1], extrapolate: "clamp" }) },
    ],
  };
}
