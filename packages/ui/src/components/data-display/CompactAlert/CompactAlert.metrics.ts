/** The compact alert's room, in spacing units; the `Alert`'s own is in `Alert.metrics.ts`. */
export const COMPACT_PADDING_UNITS = { vertical: 1, horizontal: 1.5 } as const;

/**
 * The close button's slot. The button brings its own air inside its target, so
 * the slot adds little and lets the target reach into the alert's padding.
 */
export const COMPACT_ACTION_UNITS = { paddingLeft: 0.5, marginRight: -0.5 } as const;
