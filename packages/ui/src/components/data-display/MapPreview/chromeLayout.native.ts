import { StyleSheet, type ViewStyle } from 'react-native';

import { COMPASS } from './MapPreview.metrics';

/** A 32 px button inside the 44 px a finger needs, five of them. */
export const CONTROL = { press: 44, face: 32, glyph: 20, count: 5 } as const;

/** How far every piece over the map stands from its edge: the web's `spacing(2)`. */
export const EDGE = 16;
/** The press reaches past the face, so the controls start that much nearer the edge. */
const CONTROLS_EDGE = EDGE - (CONTROL.press - CONTROL.face) / 2;

/** How many columns put every control on a map this tall. */
export const controlColumns = (height: number | undefined): number => {
  if (height === undefined) return 1;
  const perColumn = Math.max(1, Math.floor((height - CONTROLS_EDGE) / CONTROL.press));
  return Math.ceil(CONTROL.count / perColumn);
};

/** The clear space a control's press already leaves around its face. */
const SEARCH_GAP = (CONTROL.press - CONTROL.face) / 2;

/**
 * The boxes that place the pieces. `box-none` leaves the map under them to the
 * finger, and react-native-web knows it only from a sheet, never inline.
 */
export const LAYOUT = StyleSheet.create({
  /** The controls fill downwards from the top right, and start a column to the left where the map ends. */
  controls: {
    position: 'absolute',
    top: CONTROLS_EDGE,
    right: CONTROLS_EDGE,
    bottom: 0,
    left: 0,
    flexDirection: 'column',
    flexWrap: 'wrap-reverse',
    alignContent: 'flex-start',
    pointerEvents: 'box-none',
  },
  /** The search field stands between the compass and the controls, so it covers neither. */
  search: {
    position: 'absolute',
    top: EDGE,
    left: EDGE + COMPASS.size + SEARCH_GAP,
    alignItems: 'center',
    pointerEvents: 'box-none',
  },
});

/** Where a piece ends, clear of that many columns of controls. */
export const clearOf = (columns: number): ViewStyle => ({
  right: columns === 0 ? EDGE : CONTROLS_EDGE + columns * CONTROL.press,
});

/** The column of controls, and under it the scale over three lines of coordinates. */
const ROOM_FOR_BOTH = CONTROLS_EDGE + CONTROL.press * CONTROL.count + 130;

/** How many columns come down to the bottom row: on a short map the first one does. */
export const columnsAtBottom = (height: number | undefined): number =>
  height !== undefined && height < ROOM_FOR_BOTH ? 1 : 0;
