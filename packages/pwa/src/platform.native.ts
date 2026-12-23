/**
 * What KIND of session is this, on a device: an installed app, always.
 *
 * The same three questions `platform.ts` asks a browser. They are constants
 * here because running in React Native is itself the answer.
 */

/** An app from a store, or a development build, IS the installed app. */
export function isStandalone(): boolean {
  return true;
}

/** No page is open, so there is nothing to add to a home screen. */
export function isIosInstallable(): boolean {
  return false;
}

/** A phone or a tablet, which is what "on your phone" copy asks about. */
export function isHandheld(): boolean {
  return true;
}
