/**
 * WORKFLOWSTEP KEEPS ITS STYLE PROPS OFF THE DOM AND NEVER READS "undefined" (FUT-2671).
 *
 * `animated` is a style prop of the step indicator. It must be filtered by the
 * indicator's `shouldForwardProp`, or React warns that a `<div>` received a
 * non-boolean attribute. React passes the prop name as a `%s` ARGUMENT, not in
 * the format string, so every argument of every call is searched. React also
 * warns only once per prop name per module, so the spy is installed before
 * this file's first render.
 *
 * `aria-valuetext` names the current step's title only when that step exists.
 * An out-of-range `currentStep` (or no steps at all) reads `Step N of M`, with
 * the statuses left as they were.
 *
 * FUT-2773: `StepConnector`'s transition now gates on `animated` too, the same
 * way the indicator's already did. And `aria-valuenow`/`aria-valuemax` are no
 * longer asserted unclamped for an out-of-range `currentStep` — the value is
 * clamped to the valid step range, and with no steps at all both attributes
 * are omitted rather than describing an invalid range (`0 > -1`).
 *
 * `StepConnectorProps.animated` is OPTIONAL (a public type, so a required
 * field would have been a breaking change shipped as a patch/minor under this
 * repo's commit-driven release rules). Omitting it must default to the
 * connector's own prior, unconditional behaviour: always animated.
 */
import { ThemeProvider, createTheme, getContrastRatio } from '@mui/material/styles';
import { cleanup, render, screen } from '@testing-library/react';
import { afterAll, describe, expect, it, vi } from 'vitest';

import { UiProvider } from '../../../../provider/UiProvider';
import { solveBrandPalette } from '../../../../tokens/brand-palette';
import { neutralTones } from '../../../../tokens/neutral-tones';
import { createUiTheme } from '../../../../tokens/theme';
import { Box } from '../../../layout/Box/Box';
import { WorkflowStep } from '../WorkflowStep';
import { neutralStepPalette } from '../WorkflowStep.paint';
import { StepConnectorComponent } from '../WorkflowStep.parts';
import type { WorkflowStepItem, WorkflowStepProps } from '../WorkflowStep.types';

const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

afterAll(() => {
  consoleError.mockRestore();
});

const theme = createTheme();

const twoSteps: WorkflowStepItem[] = [
  { title: 'Pedido', status: 'pending' },
  { title: 'Pagamento', status: 'pending' },
];

const fourSteps: WorkflowStepItem[] = [
  { title: 'Step One', status: 'completed' },
  { title: 'Step Two', status: 'current' },
  { title: 'Step Three', status: 'pending' },
  { title: 'Step Four', status: 'pending' },
];

function renderWorkflow(props: { steps: WorkflowStepItem[]; currentStep: number; animated?: boolean }) {
  return render(
    <ThemeProvider theme={theme}>
      <WorkflowStep data-testid="workflow" {...props} />
    </ThemeProvider>,
  );
}

function callsMentioning(word: string): unknown[][] {
  return consoleError.mock.calls.filter((args) => args.some((arg) => String(arg).includes(word)));
}

describe('WorkflowStep DOM props', () => {
  it('sends `animated` to no DOM element, whether left at its default or turned off', () => {
    const first = renderWorkflow({ steps: twoSteps, currentStep: 0 });
    first.unmount();
    renderWorkflow({ steps: twoSteps, currentStep: 0, animated: false });

    expect(callsMentioning('animated')).toEqual([]);
  });

  it('keeps the indicator transition: animated by default, none when turned off', () => {
    const animatedView = renderWorkflow({ steps: twoSteps, currentStep: 0 });
    const animatedTransition = getComputedStyle(screen.getByTestId('workflow-indicator-0')).transition;
    expect(animatedTransition).not.toBe('none');
    for (const property of ['background-color', 'border-color', 'transform']) {
      expect(animatedTransition).toContain(property);
    }
    animatedView.unmount();

    renderWorkflow({ steps: twoSteps, currentStep: 0, animated: false });
    expect(getComputedStyle(screen.getByTestId('workflow-indicator-0')).transition).toBe('none');
  });

  it('gates the connector transition on `animated` the same way as the indicator', () => {
    const animatedView = renderWorkflow({ steps: twoSteps, currentStep: 0 });
    const animatedTransition = getComputedStyle(screen.getByTestId('workflow-connector-0')).transition;
    expect(animatedTransition).not.toBe('none');
    expect(animatedTransition).toContain('background-color');
    animatedView.unmount();

    renderWorkflow({ steps: twoSteps, currentStep: 0, animated: false });
    expect(getComputedStyle(screen.getByTestId('workflow-connector-0')).transition).toBe('none');
  });

  it('keeps the connector animated when a caller omits the optional `animated` field entirely', () => {
    render(
      <ThemeProvider theme={theme}>
        <StepConnectorComponent
          isCompleted={false}
          orientation="horizontal"
          variant="default"
          color="primary"
          data-testid="connector"
        />
      </ThemeProvider>,
    );

    expect(getComputedStyle(screen.getByTestId('connector')).transition).not.toBe('none');
  });
});

describe('WorkflowStep aria-valuetext', () => {
  it.each([
    { name: 'currentStep one past the last step', steps: twoSteps, currentStep: 2, text: 'Step 3 of 2' },
    { name: 'currentStep below zero', steps: twoSteps, currentStep: -1, text: 'Step 0 of 2' },
    { name: 'no steps at all', steps: [], currentStep: 0, text: 'Step 1 of 0' },
  ])('reads $text with $name, and never "undefined"', ({ steps, currentStep, text }) => {
    renderWorkflow({ steps, currentStep });

    const valueText = screen.getByRole('progressbar').getAttribute('aria-valuetext');
    expect(valueText).toBe(text);
    expect(valueText).not.toContain('undefined');
  });

  it('clamps aria-valuenow to the highest valid step when currentStep is past the last index', () => {
    renderWorkflow({ steps: twoSteps, currentStep: 2 });

    const progressBar = screen.getByRole('progressbar');
    expect(progressBar).toHaveAttribute('aria-valuenow', '1');
    expect(progressBar).toHaveAttribute('aria-valuemax', '1');
  });

  it('clamps aria-valuenow to the lowest valid step when currentStep is negative', () => {
    renderWorkflow({ steps: twoSteps, currentStep: -1 });

    const progressBar = screen.getByRole('progressbar');
    expect(progressBar).toHaveAttribute('aria-valuenow', '0');
    expect(progressBar).toHaveAttribute('aria-valuemax', '1');
  });

  it('omits aria-valuenow and aria-valuemax entirely when there are no steps', () => {
    renderWorkflow({ steps: [], currentStep: 0 });

    const progressBar = screen.getByRole('progressbar');
    expect(progressBar).not.toHaveAttribute('aria-valuenow');
    expect(progressBar).not.toHaveAttribute('aria-valuemax');
    expect(progressBar).toHaveAttribute('aria-valuemin', '0');
  });

  it('still names the current step when it exists', () => {
    renderWorkflow({ steps: fourSteps, currentStep: 1 });

    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuetext', 'Step 2 of 4: Step Two');
  });
});

describe('WorkflowStep outlined, on a surface with its own ink (FUT-8234)', () => {
  it('writes the digit in the ink of its paper, not in the one around it', () => {
    render(
      <ThemeProvider theme={theme}>
        <div style={{ color: theme.palette.common.white }}>
          <WorkflowStep steps={twoSteps} currentStep={0} variant="outlined" data-testid="workflow" />
        </div>
      </ThemeProvider>,
    );
    expect(screen.getByTestId('workflow-indicator-0')).toHaveStyle({ color: theme.palette.text.primary });
  });
});

describe('WorkflowStep inks and marks on the page (FUT-8234)', () => {
  const contrast = { text: 7, nonText: 4.5 };
  const pale = createUiTheme({ contrast, brandPalette: solveBrandPalette({ mode: 'light', primary: '#F2C94C', contrast }) });
  const { primary, text, background } = pale.palette;
  const described = fourSteps.map((step) => ({ ...step, description: `About ${step.title}` }));

  const draw = (props: Partial<WorkflowStepProps> = {}) => {
    render(
      <UiProvider theme={pale}>
        <WorkflowStep steps={described} currentStep={1} data-testid="workflow" {...props} />
      </UiProvider>,
    );
    return (part: string) => getComputedStyle(screen.getByTestId(`workflow-${part}`));
  };

  /** The declarations of the focus ring written for `element`, which jsdom never applies by itself. */
  const ringOf = (element: HTMLElement): string =>
    [...document.styleSheets]
      .flatMap((sheet) => [...sheet.cssRules])
      .filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule && rule.selectorText.endsWith(':focus-visible'))
      .filter((rule) => element.matches(rule.selectorText.replace(':focus-visible', '')))
      .map((rule) => rule.style.outline)
      .join();

  it('writes the step you are on, and draws its edge, in a shade of a pale brand that reads', () => {
    const { color, borderTopColor, backgroundColor } = draw()('indicator-1');
    expect(getContrastRatio(color, backgroundColor)).toBeGreaterThanOrEqual(contrast.text);
    expect(getContrastRatio(borderTopColor, backgroundColor)).toBeGreaterThanOrEqual(contrast.nonText);
  });

  it('keeps the brand as typed on a step that is off', () => {
    draw({ disabled: true });
    expect(screen.getByTestId('workflow-indicator-1')).toHaveStyle({ color: primary.main, borderColor: primary.main });
  });

  it('rings a focused step in a shade of a pale brand that reads on the page', () => {
    draw({ interactive: true });
    const ring = ringOf(screen.getByTestId('workflow-indicator-1'));
    const ink = /rgba?\([^)]*\)|#[0-9a-f]{3,8}/i.exec(ring)?.[0];
    expect(ring).toContain('solid');
    expect(getContrastRatio(ink ?? background.default, background.default)).toBeGreaterThanOrEqual(contrast.nonText);
  });

  it('draws the rule after a done step in a shade of a pale brand that reads on the page', () => {
    expect(getContrastRatio(draw()('connector-0').backgroundColor, background.default)).toBeGreaterThanOrEqual(contrast.nonText);
  });

  it('fills a step still ahead with the quiet track, whatever the brand, and holds its number there', () => {
    const { track } = neutralTones(pale);
    const indicator = draw()('indicator-2');
    expect(screen.getByTestId('workflow-indicator-2')).toHaveStyle({ backgroundColor: track, borderColor: track });
    expect(getContrastRatio(indicator.color, track)).toBeGreaterThanOrEqual(contrast.text);
  });

  it('solves the word of a neutral step on a theme that carries no solver of its own', () => {
    const { main, contrastText } = neutralStepPalette(pale);
    expect(main).toBe(neutralTones(pale).emphasis);
    expect(getContrastRatio(contrastText, main)).toBeGreaterThanOrEqual(4.5);
  });

  it("draws the rule before a step still ahead in the page's grey, and as a pane of the words' ink on a filled Box", () => {
    const { track } = neutralTones(pale);
    draw();
    expect(screen.getByTestId('workflow-connector-1')).toHaveStyle({ backgroundColor: track });
    cleanup();
    render(
      <UiProvider theme={pale}>
        <Box bg="primary">
          <WorkflowStep steps={described} currentStep={1} data-testid="workflow" />
        </Box>
      </UiProvider>,
    );
    expect(getComputedStyle(screen.getByTestId('workflow-connector-1')).backgroundColor).toMatch(/^rgba\(.*, 0\.\d+\)$/);
  });

  it.each([
    ['title', 'Step Two', text.primary],
    ['description', 'About Step Two', text.secondary],
  ])('holds the %s at the number the theme asks for, and leaves it as typed when off', (_part, words, typed) => {
    draw();
    expect(getContrastRatio(getComputedStyle(screen.getByText(words)).color, background.default)).toBeGreaterThanOrEqual(contrast.text);
    cleanup();
    draw({ disabled: true });
    expect(screen.getByText(words)).toHaveStyle({ color: typed });
  });
});
