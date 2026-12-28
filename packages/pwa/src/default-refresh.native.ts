/**
 * What a completed pull does on a device when the host names nothing: nothing.
 * A device has no reload of its own, so a pull with no `onRefresh` has no work
 * to do and `PullToRefresh` does not mount it.
 */
export type DefaultRefresh = (() => void | Promise<unknown>) | undefined;

export const defaultRefresh: DefaultRefresh = undefined;
