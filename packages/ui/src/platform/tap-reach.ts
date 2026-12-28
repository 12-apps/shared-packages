/** The least height and width a touch target has on a phone, in design px. */
export const TAP_FLOOR_PX = 40;

/** How far a press area reaches past a target of this size, on each side, to get to {@link TAP_FLOOR_PX}. */
export function tapReach(size: number): number {
  return Math.max(0, Math.ceil((TAP_FLOOR_PX - size) / 2));
}
