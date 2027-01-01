/** How big the screen is in a BROWSER: the window's dynamic viewport. `screen-size.native.ts` is the phone's. */
import type { ScreenSize } from './dock-geometry';

/** Read on every call, so a resized window is met as it is then. */
export function screenSize(): ScreenSize {
  return { width: window.innerWidth, height: window.innerHeight };
}
