import type { WorkflowStepVariant } from './WorkflowStep.base';
import type { InkChoices } from '../../../tokens/ink-over';
import { neutralTones } from '../../../tokens/neutral-tones';
import { augmentColor } from '../../../tokens/palette-role';
import type { RendererTheme } from '../../../tokens/renderer-theme';
import { type PaintedRole, roleLine, roleWordOver } from '../../../tokens/role-paint';
import { stepDigit, stepFills } from '../../../tokens/step-tones';
import { markHere, statedWord, wordHere } from '../../../tokens/words-on-fill';
import { aheadLine } from '../../navigation/quiet-and-lit';

/**
 * THE INDICATOR'S COLOURS, FOR BOTH RENDERERS. They read only the palette the
 * two themes share (`RendererTheme`); the one role named differently (MUI's
 * `error`, `UiTheme`'s `danger`) is passed in by each renderer. Each fill is the
 * role's as typed, and its ink reads at the number the theme declares.
 */

/** A step colour's fill, and what the theme carries beside it. */
export type StepPalette = PaintedRole & { contrastText: string };

export interface StepColors {
  backgroundColor: string;
  borderColor: string;
  textColor: string;
}

export interface StepState {
  isActive: boolean;
  isCompleted: boolean;
  isError: boolean;
  isDisabled: boolean;
  variant?: WorkflowStepVariant;
}

/** A step's word on its own ground, at the theme's number. One that is off keeps the role as typed: a disabled word is not held to a number. */
const wordOn = (theme: RendererTheme, role: PaintedRole, ground: string, isDisabled: boolean): string =>
  isDisabled ? role.main : roleWordOver(theme, role, ground);

/** `neutral` lands on the grey ramp, which has no `main`, so its pair is derived from the ramp's tone. */
export function neutralStepPalette(theme: RendererTheme): StepPalette {
  const { main, contrastText } = augmentColor(neutralTones(theme).emphasis);
  return { main, contrastText };
}

/** What a step still ahead is filled with: the track by day, the idle step's at night. */
export function pendingFill(theme: RendererTheme): string {
  return theme.palette.mode === 'dark' ? stepFills(theme).idle : neutralTones(theme).track;
}

/** The line before a step still ahead, in a bar of this step colour. */
export const pendingLine = (theme: RendererTheme, palette: StepPalette): string => aheadLine(theme, pendingFill(theme), palette);

/**
 * A pending step: the quiet track by day. At night that light grey sat under
 * light text (1.22:1), so the fill is the idle step's (FUT-8133), and its number the strongest of
 * the renderer's `inks` there. `outlined` paints no fill, and keeps its border.
 */
function pendingColors(theme: RendererTheme, { variant, isDisabled }: StepState, inks?: InkChoices): StepColors {
  const fill = pendingFill(theme);
  const night = theme.palette.mode === 'dark';
  return {
    backgroundColor: fill,
    borderColor: night && variant === 'outlined' ? neutralTones(theme).track : fill,
    textColor: stepDigit(theme, fill, theme.palette.text.secondary, { inks, off: isDisabled }),
  };
}

/** A solid circle: the colour as typed, and the ink that reads on it. */
function solidColors(theme: RendererTheme, { main, contrastText }: StepPalette, isDisabled: boolean): StepColors {
  return { backgroundColor: main, borderColor: main, textColor: wordOn(theme, { main: contrastText }, main, isDisabled) };
}

/** The ink of a step's title and description, held on what lies around the bar. One that is off gives way only where a fill lies there. */
export const contentInk = (theme: RendererTheme, ink: 'primary' | 'secondary', isDisabled: boolean): string =>
  isDisabled ? wordHere(theme, ink) : statedWord(theme, theme.palette.text[ink]);

/** The step's colour where it stands on what lies around the bar: the focus ring and the rule after a done step. */
export const stepMark = (theme: RendererTheme, palette: StepPalette): string => markHere(theme, palette);

/**
 * An indicator is one of four things, in priority order: failed, done, the step
 * you are on, or still ahead. Only the active one respects `variant` — an active
 * outlined step stays hollow with a coloured rim.
 */
export function stepColorsFor(
  theme: RendererTheme,
  palette: StepPalette,
  failed: StepPalette,
  state: StepState,
  inks?: InkChoices,
): StepColors {
  const { isActive, isCompleted, isError, isDisabled, variant } = state;
  if (isError) return solidColors(theme, failed, isDisabled);
  if (isCompleted || (isActive && variant === 'filled')) return solidColors(theme, palette, isDisabled);
  if (!isActive) return pendingColors(theme, state, inks);

  const { paper } = theme.palette.background;
  return {
    backgroundColor: paper,
    borderColor: isDisabled ? palette.main : roleLine(theme, palette),
    textColor: wordOn(theme, palette, paper, isDisabled),
  };
}
