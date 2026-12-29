import React from 'react';
import { Animated, Platform, View, type ViewStyle } from 'react-native';

import type { BoxBackground, BoxTint } from '../../layout/Box/Box.base';
import { Box } from '../../layout/Box/Box.native';

/** One wash of a ground: what a `Box` paints under what it holds. */
export interface FixedWash {
  bg?: BoxBackground;
  tint?: BoxTint;
}

/** What keeps the first column in sight: how far its cells move, and the surface they lay again over the paper. */
export interface FixedColumn {
  /** Whether the table scrolls, so there is something to hold it against. */
  held: boolean;
  /** How far the scroller took the column past its left edge. */
  past: Animated.AnimatedInterpolation<number>;
  /** Brings the column at a place out from under the fixed one. */
  reach: (at: number) => void;
  surface: FixedWash;
}

/** `FIXED_CELL`, as a browser build writes it. */
const HELD: object = { dataSet: { tableFixed: true } };

const BESIDE: ViewStyle = { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center' };

/**
 * The first column's cell under `fixedColumns`, which moves with the scroller
 * so it stays at its left. The others pass under it, so it stands on paper, with
 * the washes that hides laid again. The box is there whether the table
 * scrolls or not, so a rotation never mounts the cell anew.
 */
export const FixedCell: React.FC<{ fixed: FixedColumn; row: FixedWash; children: React.ReactNode }> = ({
  fixed,
  row,
  children,
}) => (
  <Animated.View
    {...HELD}
    style={[
      BESIDE,
      fixed.held && { zIndex: 1, transform: [{ translateX: fixed.past }] },
    ]}
  >
    {fixed.held && (
      <>
        <Box position="absolute" inset={0} bg="paper" />
        <Box position="absolute" inset={0} {...fixed.surface} />
        <Box position="absolute" inset={0} {...row} />
      </>
    )}
    {children}
  </Animated.View>
);

/** Whether the cell is the fixed column's, which is no wider than half of what shows, so its words are held to it. */
export const holdsFirst = (fixed: FixedColumn | undefined, at: number): boolean => fixed !== undefined && at === 0;

/**
 * `cell` in a {@link FixedCell} when it is the first of a table that fixes it.
 * On a device, where a scroller keeps nothing clear at its edge, another one
 * brings itself out when something in it takes focus; else it is as it is.
 */
export const fixedAt = (
  at: number,
  fixed: FixedColumn | undefined,
  row: FixedWash,
  key: string,
  cell: React.ReactElement,
): React.ReactElement => {
  if (!fixed) return cell;
  if (at === 0) {
    return (
      <FixedCell key={key} fixed={fixed} row={row}>
        {cell}
      </FixedCell>
    );
  }
  if (Platform.OS === 'web') return cell;
  return (
    <View key={key} style={BESIDE} onFocus={() => fixed.held && fixed.reach(at)}>
      {cell}
    </View>
  );
};
