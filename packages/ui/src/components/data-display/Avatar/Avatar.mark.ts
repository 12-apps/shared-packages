/**
 * How `Chip` tells our web `Avatar` from a component of the caller's, without importing it: `Chip` would then load the
 * whole Avatar. `Symbol.for`, because two copies of this file, from two entries or two bundles, must agree on it.
 */
const OURS = Symbol.for('@12-apps/ui/data-display/Avatar');

type Marked = { [OURS]?: unknown };

/** The mark is the component itself: a wrapper that copies our statics carries it too, and is not our `Avatar`. */
export const markAvatar = (avatar: object): void => {
  (avatar as Marked)[OURS] = avatar;
};

/** Whether an element's type is our `Avatar`. */
export const isOurAvatar = (type: unknown): boolean => typeof type === 'object' && type !== null && (type as Marked)[OURS] === type;
