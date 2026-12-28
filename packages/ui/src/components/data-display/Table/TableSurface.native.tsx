import React from 'react';
import { Animated, StyleSheet } from 'react-native';

import { useLoopedProgress } from '../../../platform/animation';
import { Box } from '../../layout/Box/Box.native';

import { TABLE_GLOW_COLOR, TABLE_PULSE_MS, TABLE_PULSE_TINT, type TableVariantInk } from './Table.ink';
import { TABLE_GLOW_WIDTH } from './Table.metrics';

/**
 * The web's `pulseAnimation` on the table's `::after`: a wash of the accent
 * at full strength fading out by 70% of every two-second lap. React Native
 * has no pseudo-element, so it is a layer over the table that takes no touch;
 * only its opacity moves, and the colour is the wash `Box` draws.
 */
const PulseWash: React.FC<{ testID: string }> = ({ testID }) => {
  const progress = useLoopedProgress(true, { durationMs: TABLE_PULSE_MS });
  return (
    <Animated.View
      testID={testID}
      aria-hidden
      style={[
        StyleSheet.absoluteFill,
        { pointerEvents: 'none', opacity: progress.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 0, 0] }) },
      ]}
    >
      <Box position="absolute" inset={0} tint={TABLE_PULSE_TINT} />
    </Animated.View>
  );
};

/**
 * What the variant and the effects paint round the table: the surface, the
 * frame, `glow`'s ring and `pulse`'s wash. Every colour is a neutral key from
 * `Table.ink.ts`, drawn through `Box`'s colour props.
 */
export const TableSurface: React.FC<{
  ink: TableVariantInk;
  glow: boolean;
  pulse: boolean;
  testID: string;
  children: React.ReactNode;
}> = ({ ink, glow, pulse, testID, children }) => (
  <Box
    testID={`${testID}-surface`}
    position="relative"
    bg={ink.surfaceBg}
    tint={ink.surfaceTint}
    bordered={ink.framed}
    outline={glow ? { width: TABLE_GLOW_WIDTH, color: TABLE_GLOW_COLOR } : undefined}
  >
    {children}
    {pulse && <PulseWash testID={`${testID}-pulse`} />}
  </Box>
);
