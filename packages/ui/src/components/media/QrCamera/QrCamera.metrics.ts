/**
 * The aim frame's geometry, shared so both renderers draw the same frame. In
 * px: the native renderer's dp as they stand, and the web reads the lengths
 * through `rem(theme, n)`.
 */
export const AIM = {
  /** A QR frame's share of the pane's width, and its cap. */
  qrShare: 0.64,
  qrMax: 260,
  /** A 1D frame's share of the pane's width, its cap, and its width:height. */
  barShare: 0.88,
  barMax: 400,
  barRatio: 5 / 2,
  /** The frame's line. */
  border: 3,
  /** Corner radius on a device: the default frame, and a frame sized by `aimRatio`. */
  radius: 12,
  ratioRadius: 20,
} as const;

/** The aim frame's size in a pane of this size, in the pane's own units. */
export function aimSize(
  pane: { width: number; height: number },
  options: { oneDimensional: boolean; aimRatio?: number },
): { width: number; height: number } {
  if (options.oneDimensional) {
    const across = Math.min(pane.width * AIM.barShare, AIM.barMax);
    return { width: across, height: across / AIM.barRatio };
  }
  const side =
    options.aimRatio === undefined
      ? Math.min(pane.width * AIM.qrShare, AIM.qrMax)
      : Math.min(pane.width, pane.height) * options.aimRatio;
  return { width: side, height: side };
}
