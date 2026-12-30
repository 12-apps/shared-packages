import type { ChipColor, ChipVariant } from './Chip.base';
import { SOFT_GROUND_ALPHA, SOFT_HOVER_ALPHA } from './Chip.metrics';
import { controlPaint, type FillRole } from '../../../tokens/brand-fill';
import type { UiContrast } from '../../../tokens/contrast.core';
import type { InkTheme } from '../../../tokens/ink-for';
import { remember } from '../../../tokens/remember';
import { type PaintedRole, roleSelectedMark, roleSelectedWord, roleWash, roleWashWord } from '../../../tokens/role-paint';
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
type ChipState = 'rest' | 'pressed' | 'selected';

export interface ChipColours {
  /** The chip's own ground; none where it lets what is behind it through. */
  ground?: string;
  /** The label. */
  words: string;
  /** The border, the icon and the delete glyph. */
  mark: string;
  /** The line inside a fill the page swallows, where the theme states one. */
  edge?: string;
}

/** What a chip was asked to be. `selected` shows on an outlined chip alone. */
export interface ChipLook {
  variant: ChipVariant;
  color: ChipColor;
  selected?: boolean;
}

/** A theme of either renderer: MUI names the danger role `error`. */
export interface ChipTheme extends InkTheme {
  palette: InkTheme['palette'] & {
    mode: 'light' | 'dark';
    text: { primary: string; secondary: string };
    action: { hover: string; selected: string; focus: string };
  };
}

type Roles = Partial<Record<Exclude<ChipColor, 'neutral'> | 'error', PaintedRole & FillRole>>;

const roleOf = ({ palette }: ChipTheme, color: ChipColor): (PaintedRole & FillRole) | undefined => {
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

/** An outlined chip: its words, and its border, icon and delete glyph at full strength. */
const outlined = (theme: ChipTheme, role: PaintedRole | undefined, state: ChipState): ChipColours => {
  const { text, action } = theme.palette;
  const ground = { rest: undefined, pressed: action.hover, selected: action.selected }[state];
  return {
    ground,
    words: held(theme, role ? roleSelectedWord(role) : text.primary, 'text', ground),
    mark: held(theme, role ? roleSelectedMark(theme, role) : text.secondary, 'nonText', ground),
  };
};

/** A soft chip: the role's tint, and one ink on it for the words, the icon and the delete glyph. */
const soft = (theme: ChipTheme, role: PaintedRole | undefined, state: ChipState): ChipColours => {
  const { text, action } = theme.palette;
  const pressed = state === 'pressed';
  const neutral = pressed ? action.hover : action.selected;
  const ground = role ? roleWash(role, pressed ? SOFT_HOVER_ALPHA : SOFT_GROUND_ALPHA) : neutral;
  const words = held(theme, role ? roleWashWord(role) : text.secondary, 'text', ground);
  return { ground, words, mark: words };
};

/**
 * The line inside a fill the page swallows, as the theme states it; none where a host wrote another `main` over the one it
 * was made for. Read off the role and not off `solidRole`, which brings what solves a palette into every screen with a chip.
 */
const edgeOf = ({ main, outline, declared }: PaintedRole): string | undefined => (declared?.to?.main === main && outline) || undefined;

/** A filled chip: the role's `main` exactly as the theme states it, under the role's own ink. */
const filled = (theme: ChipTheme, color: ChipColor, role: (PaintedRole & FillRole) | undefined, state: ChipState): ChipColours => {
  const { text, action } = theme.palette;
  if (!role) {
    const ground = state === 'pressed' ? action.focus : action.selected;
    return { ground, words: held(theme, text.primary, 'text', ground), mark: held(theme, text.secondary, 'nonText', ground) };
  }
  const { fill, hover, ink } = controlPaint(theme, color, role);
  const ground = state === 'pressed' ? hover : fill;
  const words = held(theme, ink, 'text', ground);
  return { ground, words, mark: words, edge: edgeOf(role) };
};

const painted = remember<ChipColours>(256);

/** What a chip paints in `state`. A picked outlined chip keeps its ground under the pointer. */
export const chipColours = (theme: ChipTheme, { variant, color, selected }: ChipLook, state: 'rest' | 'pressed'): ChipColours => {
  const shown: ChipState = selected && variant === 'outlined' ? 'selected' : state;
  return painted(
    `${variant} ${color} ${shown}`,
    () => {
      const role = roleOf(theme, color);
      if (variant === 'outlined') return outlined(theme, role, shown);
      return variant === 'soft' ? soft(theme, role, shown) : filled(theme, color, role, shown);
    },
    theme,
  );
};
