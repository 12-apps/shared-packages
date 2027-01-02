/** The native `WorkflowStep`: each line, ring, glow, ground and wash is the theme's, on the part that wears it (FUT-8234). */
import { nativeShell } from '../../../../test-utils/__tests__/contrast-shell.native';
import { BORDER, GROUND, OUTLINE, wearsItsPaints, type Worn } from '../../../../test-utils/__tests__/worn-paint';
import { useUiTheme } from '../../../../provider/use-ui-theme.native';
import type { UiTheme } from '../../../../tokens/theme';
import type { WorkflowStepBaseProps, WorkflowStepItem, WorkflowStepVariant } from '../WorkflowStep.base';
import { WorkflowStep } from '../WorkflowStep.native';
import { pendingLine, stepColorsFor, stepMark } from '../WorkflowStep.paint';

const STEPS: WorkflowStepItem[] = [
  { title: 'Done', status: 'completed' },
  { title: 'Now', status: 'current' },
  { title: 'Failed', status: 'error' },
  { title: 'Ahead', status: 'pending' },
];
const VARIANTS = ['default', 'filled', 'outlined'] as const;
const bar = (props: Partial<WorkflowStepBaseProps>): React.ReactElement => <WorkflowStep steps={STEPS} currentStep={1} interactive showIcons={false} {...props} />;
const circle = (index: number): string => `[data-testid$="-indicator-${index}"]`;
const line = (index: number): string => `[data-testid$="-connector-${index}"]`;
const AT = [
  { isActive: false, isCompleted: true, isError: false },
  { isActive: true, isCompleted: false, isError: false },
  { isActive: false, isCompleted: false, isError: true },
  { isActive: false, isCompleted: false, isError: false },
];
const colours = (theme: UiTheme, variant: WorkflowStepVariant, state: (typeof AT)[number]) => stepColorsFor(theme, theme.palette.primary, theme.palette.danger, { ...state, isDisabled: false, variant });

/** The fill and the line of each step's circle. */
const circles = (variant: WorkflowStepVariant): [string, Worn][] =>
  AT.flatMap((state, index): [string, Worn][] => [
    [`${variant}, circle ${index}`, { on: variant, part: circle(index), by: GROUND, is: (theme) => (variant === 'outlined' ? theme.palette.background.paper : colours(theme, variant, state).backgroundColor) }],
    ...(variant === 'filled' ? [] : [[`${variant}, the line round circle ${index}`, { on: variant, part: circle(index), by: BORDER, is: (theme) => colours(theme, variant, state).borderColor }] satisfies [string, Worn]]),
  ]);

wearsItsPaints(nativeShell, useUiTheme, {
  draws: () => ({ ...Object.fromEntries(VARIANTS.map((variant) => [variant, bar({ variant })])), down: bar({ orientation: 'vertical' }), success: bar({ color: 'success' }) }),
  wears: {
    ...Object.fromEntries(VARIANTS.flatMap(circles)),
    "a step's ring": { on: 'default', part: circle(1), by: OUTLINE, state: 'focus-visible', is: (theme) => stepMark(theme, theme.palette.primary), mark: true },
    'the line after a step that is done': { on: 'default', part: line(0), by: GROUND, is: (theme) => stepMark(theme, theme.palette.primary), mark: true },
    'the line after a step that is not': { on: 'default', part: line(2), by: GROUND, is: (theme) => pendingLine(theme, theme.palette.primary) },
    'the line after a done step of another colour': { on: 'success', part: line(0), by: GROUND, is: (theme) => stepMark(theme, theme.palette.success), mark: true },
    'the line down after a step that is done': { on: 'down', part: line(0), by: GROUND, is: (theme) => stepMark(theme, theme.palette.primary), mark: true },
    'the line down after a step that is not': { on: 'down', part: line(2), by: GROUND, is: (theme) => pendingLine(theme, theme.palette.primary) },
  },
});
