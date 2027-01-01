import type { ChipColor, ChipVariant } from './Chip.base';
import { SOFT_GROUND_ALPHA, SOFT_HOVER_ALPHA } from './Chip.metrics';
import { controlPaint, type FillRole } from '../../../tokens/brand-fill';
import type { ContrastLevel } from '../../../tokens/contrast.core';
import { isTranslucent } from '../../../tokens/hold-contrast';
import type { InkTheme } from '../../../tokens/ink-for';
import { remember } from '../../../tokens/remember';
import { type PaintedRole, pressedGround, rolePressedWash, roleSelectedMark, roleSelectedWord, roleWash, roleWashWord, type WashStep } from '../../../tokens/role-paint';
import { edgeOnFill, heldOnFill } from '../../../tokens/words-on-fill';
import { holdOnWash } from '../../typography/Text/Text.ink';

/**
 * WHAT A CHIP IS PAINTED IN, for both renderers (FUT-8232).
 *
 * Every colour starts from what the theme states for the role (`tokens/role-paint.ts`) and is held, at the contrast the
 * theme declares, on the ground the chip paints itself, over the page, the paper and a hovered or a selected row; inside a
 * filled `Box`, on that fill. A chip with no colour (`neutral`) takes the two text inks.
 */

/** `pressed` is the web's hover and the native press. */
type ChipState = 'rest' | 'pressed';

export interface ChipColours {
  /** The chip's own ground; none where it lets what is behind it through. */
  ground?: string;
  /** The label. */
  words: string;
  /** The border, the icon and the delete glyph. */
  mark: string;
  /** The line inside a ground that what lies around swallows: a fill's, where the theme states one, or a soft chip's in a filled `Box`. An outlined chip's border there, where its ink is lost on the fill. */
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

export type ChipRole = PaintedRole & FillRole;

type Roles = Partial<Record<Exclude<ChipColor, 'neutral'> | 'error', ChipRole>>;

const roleOf = ({ palette }: ChipTheme, color: ChipColor): ChipRole | undefined =>
  color === 'neutral' ? undefined : (palette as Roles)[color === 'danger' && 'error' in palette ? 'error' : color];

/** `ink` held where a chip stands, over the ground it paints itself. */
const held = (theme: ChipTheme, ink: string, as: ContrastLevel, ground: string | undefined): string => {
  const { mode, text, background, action } = theme.palette;
  const source = { mode, text, paper: background.paper, page: background.default, washes: [action.hover, action.selected], under: ground, theme };
  return heldOnFill(theme, holdOnWash(ink, source, as), ground);
};

/** How far a ground goes under a press. */
const STEP: WashStep = { rest: SOFT_GROUND_ALPHA, pressed: SOFT_HOVER_ALPHA };

/**
 * The line inside a fill the page swallows, as the theme states it; none where a host wrote another `main` over the one it
 * was made for. Read off the role and not off `solidRole`, which brings what solves a palette into every screen with a chip.
 */
const edgeOf = ({ main, outline, declared }: PaintedRole): string | undefined => (declared?.to?.main === main && outline) || undefined;

/**
 * `action.selected`, and under a press `typed`, the theme's other wash. The opaque ones a solved palette states differ in
 * hue and hardly in light, so there it is a step toward the `ink` written on it.
 */
const picked = ({ palette: { action: { selected, hover } } }: ChipTheme, pressed: boolean, ink: string, typed = hover): string => {
  if (!pressed) return selected;
  return isTranslucent(selected) ? typed : pressedGround(selected, ink, STEP);
};

/** A ground, the ink of the words on it, and the ink of the border and the glyphs, where that is not the words' own. */
type Drawn = [ground: string | undefined, word: string, mark?: string, edge?: string];

const outlined = (theme: ChipTheme, role: PaintedRole | undefined, pressed: boolean, selected?: boolean): Drawn => {
  const { text, action } = theme.palette;
  const word = role ? roleSelectedWord(role) : text.primary;
  const bare = pressed ? action.hover : undefined;
  return [selected ? picked(theme, pressed, word) : bare, word, role ? roleSelectedMark(theme, role) : text.secondary];
};

const drawn = (theme: ChipTheme, { variant, color, selected }: ChipLook, pressed: boolean, grey?: ChipRole): Drawn => {
  const { text: { primary, secondary }, action } = theme.palette;
  const role = roleOf(theme, color) ?? grey;
  if (variant === 'outlined') return outlined(theme, role, pressed, selected);
  const soft = variant === 'soft';
  if (!role) return soft ? [picked(theme, pressed, secondary), secondary] : [picked(theme, pressed, primary, action.focus), primary, secondary];
  if (soft) return [pressed ? rolePressedWash(role, STEP) : roleWash(role, STEP.rest), roleWashWord(role)];
  // A filled chip: the role's `main` exactly as the theme states it, under the role's own ink.
  const { fill, hover, ink } = controlPaint(theme, color, role);
  return [pressed ? hover : fill, ink, undefined, edgeOf(role)];
};

const painted = remember<ChipColours>(256);

/** What a chip paints in `state`. `grey` is the role a part with a grey of its own (a `Badge`) paints for `neutral`. */
export const chipColours = (theme: ChipTheme, look: ChipLook, state: ChipState, grey?: ChipRole): ChipColours => {
  const { variant } = look;
  return painted(
    [variant, look.color, !!look.selected, state, grey?.main].join(),
    () => {
      const [ground, word, mark, edge] = drawn(theme, look, state === 'pressed', grey);
      const words = held(theme, word, 'text', ground);
      const colours = { ground, words, mark: mark ? held(theme, mark, 'nonText', ground) : words };
      return { ...colours, edge: variant === 'filled' || !ground ? edge : edgeOnFill(theme, colours.mark, ground, variant === 'outlined') };
    },
    theme,
  );
};
