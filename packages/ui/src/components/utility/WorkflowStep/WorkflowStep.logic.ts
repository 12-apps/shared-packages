import type { WorkflowStepBaseProps, WorkflowStepItem } from './WorkflowStep.base';
import type { WorkflowStepLabels } from '../../../copy/labels';
import { EN_US_WORKFLOW_STEP_LABELS } from '../../../copy/en-US.workflow-step';
import { resolveLabels } from '../../../utils/resolve-labels';

/**
 * WHAT A WORKFLOW SAYS, FOR BOTH RENDERERS: each step's status, the defaults,
 * the words and the progressbar's values. No MUI and no react-native here.
 */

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

export type ResolvedWorkflowStepProps<P extends WorkflowStepBaseProps> = P &
  Required<Pick<WorkflowStepBaseProps, WorkflowDefaultedKeys>>;

const WORKFLOW_DEFAULTS: Pick<WorkflowStepBaseProps, WorkflowDefaultedKeys> = {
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
const definedProps = <P extends WorkflowStepBaseProps>(props: P): Partial<P> =>
  Object.fromEntries(
    Object.entries(props).filter(([, value]) => value !== undefined),
  ) as Partial<P>;

export const resolveWorkflowStepProps = <P extends WorkflowStepBaseProps>(
  props: P,
): ResolvedWorkflowStepProps<P> =>
  ({ ...WORKFLOW_DEFAULTS, ...definedProps(props) }) as ResolvedWorkflowStepProps<P>;

/** The caller's labels over the English ones, key by key. */
export const workflowLabels = (labels?: Partial<WorkflowStepLabels>): WorkflowStepLabels =>
  resolveLabels(EN_US_WORKFLOW_STEP_LABELS, labels);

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

/** What the indicator shows, in priority order: the error icon, the done icon, the step's own icon, its number. */
export function indicatorContent(
  { isError, isCompleted, showIcons, showNumbers, errorIcon, completedIcon }: {
    isError: boolean;
    isCompleted: boolean;
    showIcons: boolean;
    showNumbers: boolean;
    errorIcon?: WorkflowStepBaseProps['errorIcon'];
    completedIcon?: WorkflowStepBaseProps['completedIcon'];
  },
  step: WorkflowStepItem,
  index: number,
): { icon: WorkflowStepItem['icon'] } | { number: number } | null {
  if (isError && errorIcon) return { icon: errorIcon };
  if (isCompleted && completedIcon) return { icon: completedIcon };
  if (showIcons && step.icon) return { icon: step.icon };
  return showNumbers ? { number: index + 1 } : null;
}
