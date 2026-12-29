/**
 * Reloading an app on a device.
 *
 * A native app has no address bar and no reload of its own, so both questions
 * below answer yes. What a reload IS belongs to the host (an update service, a
 * development restart): this package adds no native module for it, so the
 * host's function is a REQUIRED option here and a build without it does not
 * compile.
 */
import { isHandheld, isStandalone } from "./platform.native";

/** Whether this session has no reload the user can reach on their own: always. */
export function needsPullToRefresh(): boolean {
  return isStandalone();
}

/** Somebody holding an installed app: always. */
export function isInstalledHandheld(): boolean {
  return isStandalone() && isHandheld();
}

export interface ReloadAppOptions {
  /** How to restart the app. A rejection reaches the caller. */
  reload: () => void | Promise<unknown>;
  /** The wait for a service-worker update. Read only in a browser. */
  timeoutMs?: number;
}

/** Restart the app through the host's own `reload`. */
export async function reloadApp(options: ReloadAppOptions): Promise<void> {
  await options.reload();
}
