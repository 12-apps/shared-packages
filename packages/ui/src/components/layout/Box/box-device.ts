/** What a box asks of a device alone: the web writes nothing for these. */
export interface BoxDeviceProps {
  /**
   * Android's `elevation`, for a layer `zIndex` alone does not raise there: it orders the box above lower
   * elevations and draws the platform's shadow under a painted box. Unset (the default), nothing is written,
   * so a `zIndex` box draws as it always has. Ignored on the web and on iOS.
   */
  androidElevation?: number;
  /**
   * An empty box that widens the room a press takes: placed `absolute` inside a control, past its edges,
   * so a press beside the words lands on the control. A device hands a touch only to a view it really
   * draws, and draws none for a box that only lays out, so native keeps this one (`collapsable={false}`).
   * The web writes nothing: an empty element takes a click as it is.
   */
  pressLayer?: boolean;
}
