import type { WorkflowStepVariant } from './WorkflowStep.base';
import { neutralTones } from '../../../tokens/neutral-tones';
import { augmentColor } from '../../../tokens/palette-role';
import type { RendererTheme } from '../../../tokens/renderer-theme';
import { type PaintedRole, roleLine, roleWordOver } from '../../../tokens/role-paint';
import { stepFills } from '../../../tokens/step-tones';
import { markHere } from '../../../tokens/words-on-fill';
import { idleLine } from '../../navigation/quiet-and-lit';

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
  variant?: WorkflowStepVariant;
}

/** `neutral` lands on the grey ramp, which has no `main`, so its pair is derived from the ramp's tone. */
export function neutralStepPalette(theme: RendererTheme): StepPalette {
  const { main, contrastText } = augmentColor(neutralTones(theme).emphasis);
  return { main, contrastText };
}

/** What a step still ahead is filled with: the track by day, the idle step's at night. */
export function pendingFill(theme: RendererTheme): string {
  return theme.palette.mode === 'dark' ? stepFills(theme).idle : neutralTones(theme).track;
}

/** The line before a step still ahead. */
export const pendingLine = (theme: RendererTheme): string => idleLine(theme, pendingFill(theme));

/**
 * A pending step: the quiet track by day. At night that light grey sat under
 * light text (1.22:1), so the fill is the idle step's (FUT-8133), and its number the strong ink. `outlined`
 * paints no fill, and keeps its border.
 */
function pendingColors(theme: RendererTheme, variant: WorkflowStepVariant | undefined): StepColors {
  const { mode, text } = theme.palette;
  const fill = pendingFill(theme);
  const night = mode === 'dark';
  return {
    backgroundColor: fill,
    borderColor: night && variant === 'outlined' ? neutralTones(theme).track : fill,
    textColor: roleWordOver(theme, { main: night ? text.primary : text.secondary }, fill),
  };
}

/** A solid circle: the colour as typed, and the ink that reads on it. */
function solidColors(theme: RendererTheme, { main, contrastText }: StepPalette): StepColors {
  return { backgroundColor: main, borderColor: main, textColor: roleWordOver(theme, { main: contrastText }, main) };
}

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
  { isActive, isCompleted, isError, variant }: StepState,
): StepColors {
  if (isError) return solidColors(theme, failed);
  if (isCompleted || (isActive && variant === 'filled')) return solidColors(theme, palette);
  if (!isActive) return pendingColors(theme, variant);

  const { paper } = theme.palette.background;
  return { backgroundColor: paper, borderColor: roleLine(theme, palette), textColor: roleWordOver(theme, palette, paper) };
}
