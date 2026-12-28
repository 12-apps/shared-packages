/** The least height and width a touch target has on a phone, in design px. */
export const TAP_FLOOR_PX = 40;

/** How far a press area reaches past a target of this size, on each side, to get to `floor` ({@link TAP_FLOOR_PX} unless a caller asks for more). */
export function tapReach(size: number, floor: number = TAP_FLOOR_PX): number {
  return Math.max(0, Math.ceil((floor - size) / 2));
}
