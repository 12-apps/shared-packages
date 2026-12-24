import type { Theme } from '@mui/material/styles/index.js';

import type { WorkflowStepItem, WorkflowStepProps } from './WorkflowStep.types';
import type { WorkflowStepLabels } from '../../../copy/labels';
import { EN_US_UI_LABELS } from '../../../en-US.labels';
import { resolveLabels } from '../../../utils/resolve-labels';
import { themeContrast } from '../../../tokens/contrast';
import { tintOf } from '../../../tokens/declared-role';
import { keptLine } from '../../../tokens/held-line';
import { absoluteInk, inkPair, neutralTones } from '../../../tokens/ink';
import { pageAround } from '../../../tokens/page-around';
import { edgeShade } from '../../../tokens/role-shade';
import { accentFor, paletteKey } from '../../../tokens/scales';
import { stepFills, stepInkOver } from '../../../tokens/step-tones';

type StepColor = NonNullable<WorkflowStepProps['color']>;
type StepSize = NonNullable<WorkflowStepProps['size']>;

const INDICATOR_SIZE: Record<StepSize, number> = {
  xs: 20,
  sm: 24,
  md: 32,
  lg: 40,
  xl: 48,
};

export const indicatorSizeFor = (size?: StepSize): number =>
  INDICATOR_SIZE[size as StepSize] ?? INDICATOR_SIZE.md;

interface StepPalette {
  main: string;
  contrastText: string;
}

/**
 * The step's colour pair, keyed through `paletteKey` so `danger` reads MUI's
 * `error` (the palette has no `danger`). `neutral` lands on `grey`, a ramp with
 * no `main`, so its pair is derived from the ramp — with the contrast computed,
 * not assumed.
 */
export const stepPalette = (theme: Theme, color?: StepColor): StepPalette => {
  const key = paletteKey(color || 'primary');
  if (key === 'grey') {
    const { main } = accentFor(theme, 'neutral');
    return {
      main,
      contrastText: theme.palette.getContrastText(main),
    };
  }

  return theme.palette[key];
};

export interface StepColors {
  backgroundColor: string;
  borderColor: string;
  textColor: string;
}

interface StepState {
  isActive: boolean;
  isCompleted: boolean;
  isError: boolean;
  variant?: WorkflowStepProps['variant'];
}

/** What a step still ahead is filled with, its connector too: the track by day, the idle step's at night. */
export function pendingFill(theme: Theme): string {
  return theme.palette.mode === 'dark' ? stepFills(theme).idle : keptLine(theme, neutralTones(theme).track);
}

/** {@link pendingFill} as the theme types it by day, before a gradient Card holds it. */
export const pendingTyped = (theme: Theme): string => (theme.palette.mode === 'dark' ? pendingFill(theme) : neutralTones(theme).track);

/**
 * A pending step: the quiet track by day. At night that light grey sat under
 * light text (1.22:1), so the fill is the idle step's (FUT-8133). `outlined`
 * paints no fill, and keeps its border. The fill is seen against what is `around` the workflow (FUT-8028).
 */
function pendingColors(theme: Theme, variant: WorkflowStepProps['variant'], around: Theme) {
  const { track } = neutralTones(theme);
  const ink = theme.palette.text.secondary;
  const ground = variant === 'outlined' ? theme : around;
  const fill = pendingFill(ground);
  return {
    backgroundColor: fill,
    borderColor: variant === 'outlined' && theme.palette.mode === 'dark' ? track : fill,
    textColor: stepInkOver(ground, fill, ink, inkPair(theme)),
  };
}

/**
 * Whether the circle lies on a grey or a paper of the page's rather than on the role: what it
 * writes and rims reads there, whatever filled surface the workflow stands on (FUT-8028).
 */
export const paintsOwnGround = ({ isActive, isCompleted, isError, variant }: StepState): boolean =>
  variant === 'outlined' || !(isError || isCompleted || (isActive && variant === 'filled'));

/**
 * The coloured rim of a circle that lies on a paper of its own, seen against what holds the workflow
 * ({@link edgeShade}); nothing where the rim is not a role's, or the circle is the role itself.
 */
export const rimShade = (around: Theme, color: StepColor | undefined, state: StepState): string | undefined => {
  const page = pageAround(around);
  if (!page || !paintsOwnGround(state) || !(state.isError || state.isCompleted || state.isActive)) return undefined;
  const role = state.isError ? page.palette.error : stepPalette(page, color);
  return edgeShade(around, { typed: tintOf(role), shade: role.main }, page.palette.background.paper, themeContrast(page).nonText, absoluteInk(page));
};

/**
 * An indicator is one of four things, in priority order: failed, done, the step
 * you are on, or still ahead. Only the active one respects `variant` — an active
 * outlined step stays hollow with a coloured rim.
 */
export const stepColors = (
  theme: Theme,
  palette: StepPalette,
  { isActive, isCompleted, isError, variant }: StepState,
  around: Theme = theme,
): StepColors => {
  if (isError) {
    return {
      backgroundColor: theme.palette.error.main,
      borderColor: theme.palette.error.main,
      textColor: theme.palette.error.contrastText,
    };
  }

  if (isCompleted) {
    return {
      backgroundColor: palette.main,
      borderColor: palette.main,
      textColor: palette.contrastText,
    };
  }

  if (isActive) {
    const filled = variant === 'filled';
    return {
      backgroundColor: filled ? palette.main : theme.palette.background.paper,
      borderColor: palette.main,
      textColor: filled ? palette.contrastText : palette.main,
    };
  }

  return pendingColors(theme, variant, around);
};

/**
 * A step that declares `error` keeps it; the rest are positioned against
 * `currentStep`, so a caller only has to move one number to advance the workflow.
 */
export const withDerivedStatus = (
  steps: WorkflowStepItem[],
  currentStep: number,
): WorkflowStepItem[] =>
  steps.map((step, index) => {
    const derivable =
      step.status === 'pending' || step.status === 'current' || step.status === 'completed';

    if (!derivable) return { ...step, status: step.status };

    if (index < currentStep) return { ...step, status: 'completed' as const };
    if (index === currentStep) return { ...step, status: 'current' as const };
    return { ...step, status: 'pending' as const };
  });

type WorkflowDefaultedKeys =
  | 'currentStep'
  | 'variant'
  | 'orientation'
  | 'color'
  | 'size'
  | 'showProgress'
  | 'animated'
  | 'interactive'
  | 'showNumbers'
  | 'showIcons'
  | 'disabled';

type ResolvedWorkflowStepProps = WorkflowStepProps &
  Required<Pick<WorkflowStepProps, WorkflowDefaultedKeys>>;

const WORKFLOW_DEFAULTS: Pick<WorkflowStepProps, WorkflowDefaultedKeys> = {
  currentStep: 0,
  variant: 'default',
  orientation: 'horizontal',
  color: 'primary',
  size: 'md',
  showProgress: true,
  animated: true,
  interactive: false,
  showNumbers: true,
  showIcons: false,
  disabled: false,
};

// Strips explicitly-undefined props before the merge, so `size={undefined}` still
// falls back to the default exactly as a destructuring default would.
const definedProps = (props: WorkflowStepProps): Partial<WorkflowStepProps> =>
  Object.fromEntries(
    Object.entries(props).filter(([, value]) => value !== undefined),
  ) as Partial<WorkflowStepProps>;

export const resolveWorkflowStepProps = (
  props: WorkflowStepProps,
): ResolvedWorkflowStepProps =>
  ({ ...WORKFLOW_DEFAULTS, ...definedProps(props) }) as ResolvedWorkflowStepProps;

/** The caller's labels over the English ones, key by key. */
export const workflowLabels = (labels?: Partial<WorkflowStepLabels>): WorkflowStepLabels =>
  resolveLabels(EN_US_UI_LABELS.workflowStep, labels);

/**
 * The progressbar's `aria-valuetext`: `Step N of M: <title>` while `currentStep`
 * names a step, and `Step N of M` when it does not (past the end, below zero, or
 * no steps at all), so a screen reader never reads a missing title as
 * "undefined". The index itself is not clamped (FUT-2671).
 */
export const progressValueText = (
  steps: readonly WorkflowStepItem[],
  currentStep: number,
  labels?: Partial<WorkflowStepLabels>,
): string => {
  const position = workflowLabels(labels).progress(currentStep + 1, steps.length);
  const step = steps[currentStep];
  return step === undefined ? position : `${position}: ${step.title}`;
};

export interface ProgressValueRange {
  max?: number;
  now?: number;
}

/**
 * The progressbar's `aria-valuemax`/`aria-valuenow` pair (FUT-2773). With no
 * steps at all there is no meaningful range to report — a `role="progressbar"`
 * with zero steps has nothing to measure, and WAI-ARIA's own value attributes
 * are optional for exactly this case (an indeterminate progressbar omits
 * `aria-valuenow`) — so both are left out rather than asserting the invalid
 * range `aria-valuemax={-1}` with `aria-valuenow={0}`. Otherwise `currentStep`
 * is clamped to `[0, steps.length - 1]` so the reported value never falls
 * outside `[aria-valuemin, aria-valuemax]`, however far `currentStep` strays.
 */
export const progressValueRange = (
  steps: readonly WorkflowStepItem[],
  currentStep: number,
): ProgressValueRange => {
  if (steps.length === 0) return {};

  const max = steps.length - 1;
  return { max, now: Math.min(Math.max(currentStep, 0), max) };
};
