import type { WorkflowStepVariant } from './WorkflowStep.base';
import { contrastText, type InkChoices } from '../../../tokens/ink-over';
import { neutralTones } from '../../../tokens/neutral-tones';
import type { RendererTheme } from '../../../tokens/renderer-theme';
import { stepFills, stepInkOver } from '../../../tokens/step-tones';

/**
 * THE INDICATOR'S COLOURS, FOR BOTH RENDERERS. They read only the palette the
 * two themes share (`RendererTheme`); the one role named differently (MUI's
 * `error`, `UiTheme`'s `danger`) and the light/dark inks (MUI's
 * `palette.common`) are passed in by each renderer.
 */

/** A step colour's fill and the ink drawn on it. */
export interface StepPalette {
  main: string;
  contrastText: string;
}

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

/**
 * `neutral` lands on the grey ramp, which has no `main`, so its pair is derived
 * from the ramp, with the contrast computed, not assumed: the host's own
 * `getContrastText` where its theme has one (MUI's), the same rule at MUI's
 * defaults where it has none.
 */
export function neutralStepPalette(theme: RendererTheme): StepPalette {
  const main = neutralTones(theme).emphasis;
  return { main, contrastText: theme.palette.getContrastText?.(main) ?? contrastText(main) };
}

/** What a step still ahead is filled with, its connector too: the track by day, the idle step's at night. */
export function pendingFill(theme: RendererTheme): string {
  return theme.palette.mode === 'dark' ? stepFills(theme).idle : neutralTones(theme).track;
}

/**
 * A pending step: the quiet track by day. At night that light grey sat under
 * light text (1.22:1), so the fill is the idle step's (FUT-8133). `outlined`
 * paints no fill, and keeps its border.
 */
function pendingColors(theme: RendererTheme, variant: WorkflowStepVariant | undefined, inks?: InkChoices): StepColors {
  const { track } = neutralTones(theme);
  const ink = theme.palette.text.secondary;
  const fill = pendingFill(theme);
  if (theme.palette.mode !== 'dark') return { backgroundColor: fill, borderColor: fill, textColor: ink };
  return {
    backgroundColor: fill,
    borderColor: variant === 'outlined' ? track : fill,
    textColor: stepInkOver(theme, fill, ink, inks),
  };
}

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
  inks?: InkChoices,
): StepColors {
  if (isError) {
    return { backgroundColor: failed.main, borderColor: failed.main, textColor: failed.contrastText };
  }

  if (isCompleted) {
    return { backgroundColor: palette.main, borderColor: palette.main, textColor: palette.contrastText };
  }

  if (isActive) {
    const filled = variant === 'filled';
    return {
      backgroundColor: filled ? palette.main : theme.palette.background.paper,
      borderColor: palette.main,
      textColor: filled ? palette.contrastText : palette.main,
    };
  }

  return pendingColors(theme, variant, inks);
}
