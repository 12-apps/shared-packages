/** The native `ContextMenu`'s numbers: px, ms. */
export const CONTEXT_MENU_MIN_WIDTH = 160;
/** From the finger or the mouse to the menu's corner, as on the web. */
export const POINT_OFFSET = { x: 2, y: -6 } as const;
/** How long a finger rests before the menu opens: React Native's own long press. */
export const LONG_PRESS_MS = 500;
/** How far a finger may drift and still be resting: React Native's own long press. */
export const LONG_PRESS_DRIFT = 10;
