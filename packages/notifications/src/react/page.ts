/**
 * Whether this runs in a page (a browser's document) rather than on a device.
 *
 * For what differs in MEANING between the two: which push there is to offer,
 * and how a description reaches a screen reader. Never for how a thing looks,
 * which `@12-apps/ui` answers on each.
 */
export function hasPage(): boolean {
  return typeof document !== 'undefined';
}
