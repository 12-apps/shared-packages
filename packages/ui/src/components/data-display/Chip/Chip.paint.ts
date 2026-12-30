import type { ChipColor } from './Chip.base';
import type { UiContrast } from '../../../tokens/contrast.core';
import type { InkTheme } from '../../../tokens/ink-for';
import { remember } from '../../../tokens/remember';
import { type PaintedRole, roleSelectedMark, roleSelectedWord } from '../../../tokens/role-paint';
import { heldOnFill } from '../../../tokens/words-on-fill';
import { holdOnWash } from '../../typography/Text/Text.ink';

/**
 * WHAT A CHIP IS PAINTED IN, for both renderers (FUT-8232).
 *
 * Every colour starts from what the theme states for the role (`tokens/role-paint.ts`) and is held, at the contrast the
 * theme declares, on the ground the chip paints itself, over the page, the paper and a hovered or a selected row; inside a
 * filled `Box`, on that fill. A chip with no colour (`neutral`) takes the two text inks.
 */

/** `pressed` is the web's hover and the native press. */
export type ChipState = 'rest' | 'pressed' | 'selected';

export interface ChipColours {
  /** The chip's own ground; none where it lets what is behind it through. */
  ground?: string;
  /** The label. */
  words: string;
  /** The border, the icon and the delete glyph. */
  mark: string;
}

/** A theme of either renderer: MUI names the danger role `error`. */
export interface ChipTheme extends InkTheme {
  palette: InkTheme['palette'] & {
    mode: 'light' | 'dark';
    text: { primary: string; secondary: string };
    action: { hover: string; selected: string };
  };
}

type Roles = Partial<Record<Exclude<ChipColor, 'neutral'> | 'error', PaintedRole>>;

const roleOf = ({ palette }: ChipTheme, color: ChipColor): PaintedRole | undefined => {
  if (color === 'neutral') return undefined;
  const roles = palette as Roles;
  return color === 'danger' ? (roles.error ?? roles.danger) : roles[color];
};

/** `ink` held where a chip stands, over the ground it paints itself. */
const held = (theme: ChipTheme, ink: string, as: keyof UiContrast, ground: string | undefined): string => {
  const { mode, text, background, action } = theme.palette;
  const source = { mode, text, paper: background.paper, page: background.default, washes: [action.hover, action.selected], under: ground, theme };
  return heldOnFill(theme, holdOnWash(ink, source, as), ground);
};

const painted = remember<ChipColours>(256);

/** An outlined chip: its words, and its border, icon and delete glyph at full strength. */
export const outlinedColours = (theme: ChipTheme, color: ChipColor, state: ChipState): ChipColours =>
  painted(
    `outlined ${color} ${state}`,
    () => {
      const role = roleOf(theme, color);
      const { text, action } = theme.palette;
      const ground = { rest: undefined, pressed: action.hover, selected: action.selected }[state];
      return {
        ground,
        words: held(theme, role ? roleSelectedWord(role) : text.primary, 'text', ground),
        mark: held(theme, role ? roleSelectedMark(theme, role) : text.secondary, 'nonText', ground),
      };
    },
    theme,
  );
