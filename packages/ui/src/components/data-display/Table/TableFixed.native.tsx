import React from 'react';
import { Animated } from 'react-native';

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
  surface: FixedWash;
}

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
    style={[
      { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center' },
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

/** `cell` in a {@link FixedCell} when it is the first of a table that fixes it, else as it is. */
export const fixedAt = (
  at: number,
  fixed: FixedColumn | undefined,
  row: FixedWash,
  key: string,
  cell: React.ReactElement,
): React.ReactElement =>
  fixed && at === 0 ? (
    <FixedCell key={key} fixed={fixed} row={row}>
      {cell}
    </FixedCell>
  ) : (
    cell
  );
