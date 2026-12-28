import type { UiContrastOptions } from './contrast.core';

/** What {@link flatGrounds} reads of a theme, on either renderer. */
export interface GroundedTheme {
  /** The theme's own numbers, for a wash that has to weigh its label too. */
  contrast?: UiContrastOptions;
  palette: { background: { default: string; paper: string } };
  /** The grounds this theme is calculated on, where they are not the page and the paper (`palette-role`'s `onGrounds`). */
  heldOn?: readonly string[];
  /** Those grounds as the theme typed them, one for one, where they had to move. */
  typedOn?: readonly string[];
}

/** What lies behind a fill of this theme: the grounds it is calculated on, else its page and its paper. */
export const flatGrounds = ({ palette, heldOn }: GroundedTheme): string[] => [...(heldOn ?? [palette.background.default, palette.background.paper])];
