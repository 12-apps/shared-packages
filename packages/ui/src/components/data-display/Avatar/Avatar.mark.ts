/**
 * How `Chip` tells our web `Avatar` from a component of the caller's, without importing it: `Chip` would then load the
 * whole Avatar. A named key and not a `Symbol()`, because two copies of this file, from two entries or two bundles, must agree on it.
 *
 * The mark is the component itself: a wrapper that copies our statics carries it too, and is not our `Avatar`. `Avatar`
 * writes it on itself, beside its `displayName`: a call from here would run at import, and a bundler may drop one.
 */
export type MarkedAvatar = { ours12AppsAvatar?: unknown };

/** Whether an element's type is our `Avatar`. */
export const isOurAvatar = (type: unknown): boolean => (type as MarkedAvatar).ours12AppsAvatar === type;
