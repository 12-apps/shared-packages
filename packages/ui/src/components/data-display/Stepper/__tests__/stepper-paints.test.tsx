/** The web `Stepper`: each line, ring, glow, ground and wash is the theme's, on the part that wears it (FUT-8234). */
import type { Theme } from '@mui/material/styles/index.js';
import { useTheme } from '@mui/material/styles/index.js';

import { webShell } from '../../../../test-utils/__tests__/contrast-shell';
import { GROUND, OUTLINE, SHADOW, wearsItsPaints } from '../../../../test-utils/__tests__/worn-paint';
import type { UiTheme } from '../../../../tokens/theme';
import { inkPair } from '../../../../tokens/ink';
import { roleWord } from '../../../../tokens/role-paint';
import { stepDisabledInk, stepFills } from '../../../../tokens/step-tones';
import { statedWord } from '../../../../tokens/words-on-fill';
import { oppositeAbsolute } from '../../../form/Button/Button.ripple';
import { Stepper } from '../Stepper';
import type { Step, StepperBaseProps } from '../Stepper.base';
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
/** What the filled Button's ring is drawn over, whatever ground the circle is on. */
const HALO = (theme: UiTheme): string => theme.palette.background.paper;
/** The circle while a press spreads in it, which jsdom never draws by itself. */
const pressed = (drawn: Element | null): Element => {
  const ripple = document.createElement('span');
  ripple.className = 'MuiTouchRipple-ripple';
  drawn?.querySelector(circle(2))?.append(ripple);
  return ripple;
};
const rippled = (theme: UiTheme): string => {
  const { color, backgroundColor } = circlePaint(theme, false).rest;
  return oppositeAbsolute(theme as unknown as Theme, color, backgroundColor);
};

wearsItsPaints(webShell, useTheme, {
  draws: () => ({ across: row(), down: row({ orientation: 'vertical' }), off: row({ steps: STEPS.map((step) => ({ ...step, disabled: true })) }) }),
  wears: {
    'the line after a step that is done': { on: 'across', part: line(0), by: GROUND, is: (theme) => connectorInk(theme, true), mark: true },
    'the line after a step that is not': { on: 'across', part: line(1), by: GROUND, is: (theme) => connectorInk(theme, false) },
    'the line down after a step that is done': { on: 'down', part: line(0), by: GROUND, is: (theme) => connectorInk(theme, true), mark: true },
    'the line down after a step that is not': { on: 'down', part: line(1), by: GROUND, is: (theme) => connectorInk(theme, false) },
    'a circle ahead': { on: 'across', part: circle(2), by: GROUND, is: (theme) => circlePaint(theme, false).rest.backgroundColor },
    'the current circle': { on: 'across', part: circle(1), by: GROUND, is: (theme) => circlePaint(theme, true).rest.backgroundColor },
    'a circle that is off': { on: 'off', part: circle(2), by: GROUND, is: (theme) => stepFills(theme).disabled },
    'a circle ahead under a pointer': { on: 'across', part: circle(2), by: GROUND, state: 'hover', is: (theme) => circlePaint(theme, false).hover.backgroundColor },
    'the current circle under a pointer': { on: 'across', part: circle(1), by: GROUND, state: 'hover', is: (theme) => theme.palette.primary.dark },
    "the current step's label": { on: 'across', part: label(1), by: ['color'], is: BRAND_WORD },
    "the label of a step ahead": { on: 'across', part: label(2), by: ['color'], is: (theme) => statedWord(theme, theme.palette.text.primary) },
    "a circle's ring": { on: 'across', part: circle(2), by: OUTLINE, state: 'focus-visible', is: (theme) => theme.palette.text.primary, mark: HALO },
    'the halo in that ring': { on: 'across', part: circle(2), by: SHADOW, state: 'focus-visible', is: HALO },
    "a press's ripple under the digit": { on: 'across', part: pressed, by: ['color'], is: rippled },
    "a circle's digit, off": { on: 'off', part: circle(2), by: ['color'], is: (theme) => stepDisabledInk(theme, inkPair(theme as unknown as Theme)) },
  },
});
