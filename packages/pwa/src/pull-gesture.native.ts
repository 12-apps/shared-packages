/**
 * The pull-to-refresh gesture on a device: the same arithmetic, and no document.
 *
 * `documentAtTop` and `pullBlockedBy` ask a DOM tree, which a device does not
 * have. Both answer what they answer in a browser build with no document:
 * `false`.
 */
export {
  createPullTracker,
  DEFAULT_PULL_GEOMETRY,
  type PullGeometry,
  type PullPhase,
  type PullPoint,
  type PullTracker,
  type PullUpdate,
  resistPull,
} from "./pull-tracker";

/** Kept so a shared call site compiles; a device has no attribute to read it from. */
export const PULL_REFRESH_OPT_OUT_ATTR = "data-pull-refresh";

/** No element can hold the gesture back: a device has no elements. */
export const pullBlockedBy: (target: unknown, boundary: unknown) => boolean = () => false;

/** There is no document to be at the top of. */
export function documentAtTop(): boolean {
  return false;
}
