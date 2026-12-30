/** The device's side of `link-target.ts`: same name. */

/**
 * A device has no address bar to load a path of the app in, so the press goes
 * through the router the host binds with `@12-apps/ui`'s `NavigationProvider`.
 */
export const linkTarget = (path: string): { to: string } => ({ to: path });
