import type { SizeValue } from '../../../tokens/vocabulary';

/** The numbers the web's `Menubar.styles.ts` draws with, in px; `padding` in steps of the theme's spacing. */
interface MenubarSize {
  minHeight: number;
  fontSize: number;
  paddingVertical: number;
  paddingHorizontal: number;
}

export const MENUBAR_SIZES: Record<SizeValue, MenubarSize> = {
  xs: { minHeight: 40, fontSize: 12, paddingVertical: 0.5, paddingHorizontal: 1 },
  sm: { minHeight: 48, fontSize: 14, paddingVertical: 0.75, paddingHorizontal: 1.5 },
  md: { minHeight: 56, fontSize: 16, paddingVertical: 1, paddingHorizontal: 2 },
  lg: { minHeight: 64, fontSize: 18, paddingVertical: 1.25, paddingHorizontal: 2.5 },
  xl: { minHeight: 72, fontSize: 20, paddingVertical: 1.5, paddingHorizontal: 3 },
};

/** `MenubarGroup`'s own button: a plain text button, 40 px tall on a phone. */
export const GROUP_SIZE: MenubarSize = { minHeight: 40, fontSize: 14, paddingVertical: 0.75, paddingHorizontal: 1 };

/** MUI's `min-width` for a button that carries a label. */
export const BAR_BUTTON_MIN_WIDTH = 64;
export const BAR_BUTTON_LINE_HEIGHT = 1.75;
export const CHEVRON_SIZE = 20;
export const SPINNER_SIZE = 20;
export const BAR_MENU_MIN_WIDTH = 200;

/** How much of the glass's paper is painted, `thin` with the `glass` flag, and of the divider in the line under it. */
export const GLASS = { share: 0.8, thin: 0.1, line: 0.1 } as const;
/** How much of a colour lies under an item that is pointed at or pressed, where the theme states no wash of its own. */
export const ITEM_WASH = 0.08;
export const GLOW = { radius: 20, alpha: 0.4 } as const;
export const PULSE = { durationMs: 2000, low: 0.8 } as const;
export const BAR_ELEVATION = 4;
