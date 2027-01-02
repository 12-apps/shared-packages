/** The native `Stepper`: each line, ring, glow, ground and wash is the theme's, on the part that wears it (FUT-8234). */
import { nativeShell } from '../../../../test-utils/__tests__/contrast-shell.native';
import { GROUND, wearsItsPaints } from '../../../../test-utils/__tests__/worn-paint';
import { useUiTheme } from '../../../../provider/use-ui-theme.native';
import { roleWord } from '../../../../tokens/role-paint';
import { stepDisabledInk, stepFills } from '../../../../tokens/step-tones';
import type { UiTheme } from '../../../../tokens/theme';
import { statedWord } from '../../../../tokens/words-on-fill';
import type { Step, StepperBaseProps } from '../Stepper.base';
import { Stepper } from '../Stepper.native';
import { circlePaint, connectorInk } from '../Stepper.paint';

const STEPS: Step[] = [{ id: 'a', label: 'Done' }, { id: 'b', label: 'Now' }, { id: 'c', label: 'Ahead' }];
const row = (props: Partial<StepperBaseProps> = {}): React.ReactElement => (
  <Stepper steps={STEPS} activeId="b" completed={new Set(['a'])} onStepChange={() => undefined} variant="non-linear" clickable {...props} />
);
const circle = (index: number): string => `[data-testid="stepper-step-icon-${index}"]`;
const label = (index: number): string => `[data-testid="stepper-step-label-${index}"]`;
/** The brand's own word, which tells the current step from the others. */
const BRAND_WORD = (theme: UiTheme): string => statedWord(theme, roleWord(theme.palette.primary));
const line = (index: number): string => `[data-testid="stepper-connector-${index}"]`;

wearsItsPaints(nativeShell, useUiTheme, {
  draws: () => ({ across: row(), down: row({ orientation: 'vertical' }), off: row({ steps: STEPS.map((step) => ({ ...step, disabled: true })) }) }),
  wears: {
    'the line after a step that is done': { on: 'across', part: line(0), by: GROUND, is: (theme) => connectorInk(theme, true), mark: true },
    'the line after a step that is not': { on: 'across', part: line(1), by: GROUND, is: (theme) => connectorInk(theme, false) },
    'the line down after a step that is done': { on: 'down', part: line(0), by: GROUND, is: (theme) => connectorInk(theme, true), mark: true },
    'the line down after a step that is not': { on: 'down', part: line(1), by: GROUND, is: (theme) => connectorInk(theme, false) },
    'a circle ahead': { on: 'across', part: circle(2), by: GROUND, is: (theme) => circlePaint(theme, false).rest.backgroundColor },
    'the current circle': { on: 'across', part: circle(1), by: GROUND, is: (theme) => circlePaint(theme, true).rest.backgroundColor },
    "the current step's label": { on: 'across', part: `${label(1)} *`, by: ['color'], is: BRAND_WORD },
    "the label of a step ahead": { on: 'across', part: `${label(2)} *`, by: ['color'], is: (theme) => statedWord(theme, theme.palette.text.primary) },
    'a circle that is off': { on: 'off', part: circle(2), by: GROUND, is: (theme) => stepFills(theme).disabled },
    "a circle's digit, off": { on: 'off', part: `${circle(2)} *`, by: ['color'], is: (theme) => stepDisabledInk(theme) },
  },
});
