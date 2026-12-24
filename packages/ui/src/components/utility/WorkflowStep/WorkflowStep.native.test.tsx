import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Text, View } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { WorkflowStep } from './WorkflowStep.native';
import { INDICATOR_SIZE } from './WorkflowStep.metrics';
import { neutralStepPalette, pendingFill } from './WorkflowStep.paint';
import { connectorStyle, contentStyle, indicatorRing, indicatorTapSlop, stepPaletteOf } from './WorkflowStep.parts.native';
import type { WorkflowStepItem } from './WorkflowStep.types.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { UiProvider } from '../../../provider/UiProvider.native';
import { blend, decomposeColor, getContrastRatio } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';

/** Rendered through react-native-web: `testID` is `data-testid`, `role` is the DOM role. */
const light = createUiTheme();
const dark = createUiTheme({ mode: 'dark' });

/** A fresh list per call, so no test shares state with another. */
const makeSteps = (): WorkflowStepItem[] => [
  { title: 'Abrir comanda', status: 'pending' },
  { title: 'Pedido', description: 'Itens da mesa', status: 'pending' },
  { title: 'Pagamento', status: 'pending' },
  { title: 'Fechar', status: 'pending' },
];

const indicator = (i: number) => screen.getByTestId(`wf-indicator-${i}`);

afterEach(() => {
  vi.restoreAllMocks();
});

describe('WorkflowStep (native)', () => {
  it('is a progressbar whose values say where the workflow is, as the web says it', () => {
    render(<WorkflowStep data-testid="wf" steps={makeSteps()} currentStep={1} />);
    const bar = screen.getByRole('progressbar');
    expect(bar).toHaveAttribute('data-testid', 'wf');
    expect(bar).toHaveAttribute('aria-valuemin', '0');
    expect(bar).toHaveAttribute('aria-valuemax', '3');
    expect(bar).toHaveAttribute('aria-valuenow', '1');
    expect(bar).toHaveAttribute('aria-valuetext', 'Step 2 of 4: Pedido');
  });

  it('leaves the range out with no steps at all, and draws no row', () => {
    render(<WorkflowStep data-testid="wf" steps={[]} />);
    const bar = screen.getByRole('progressbar');
    expect(bar).not.toHaveAttribute('aria-valuemax');
    expect(bar).not.toHaveAttribute('aria-valuenow');
    expect(bar).toHaveAttribute('aria-valuetext', 'Step 1 of 0');
    expect(screen.queryAllByTestId(/^wf-indicator-/)).toHaveLength(0);
  });

  it('draws each step with its indicator, its text, and a connector to the next only', () => {
    render(<WorkflowStep data-testid="wf" steps={makeSteps()} currentStep={1} />);
    expect(screen.getByTestId('wf-content-1')).toHaveTextContent('PedidoItens da mesa');
    expect(screen.getAllByTestId(/^wf-connector-/).map((el) => el.dataset.testid)).toEqual(['wf-connector-0', 'wf-connector-1', 'wf-connector-2']);
    expect(indicator(0)).toHaveTextContent('1');
    expect(indicator(3)).toHaveTextContent('4');
  });

  it('draws no connector when showProgress is off', () => {
    render(<WorkflowStep data-testid="wf" steps={makeSteps()} showProgress={false} />);
    expect(screen.getAllByTestId(/^wf-indicator-/)).toHaveLength(4);
    expect(screen.queryAllByTestId(/^wf-connector-/)).toHaveLength(0);
  });

  it('says "selected" on the current indicator, which a device reads where it drops aria-current', () => {
    const { rerender } = render(<WorkflowStep data-testid="wf" steps={makeSteps()} currentStep={1} />);
    expect(screen.getAllByTestId(/^wf-indicator-/).map((el) => el.getAttribute('aria-selected'))).toEqual([null, 'true', null, null]);
    rerender(<WorkflowStep data-testid="wf" steps={makeSteps()} currentStep={3} interactive onStepClick={() => undefined} />);
    expect(screen.getAllByTestId(/^wf-indicator-/).map((el) => el.getAttribute('aria-selected'))).toEqual([null, null, null, 'true']);
  });

  it('names each indicator and marks the current one, in the host words when given', () => {
    const { rerender } = render(<WorkflowStep data-testid="wf" steps={makeSteps()} currentStep={1} />);
    expect(indicator(0)).toHaveAttribute('aria-label', 'Step 1: Abrir comanda');
    expect(indicator(1)).toHaveAttribute('aria-current', 'step');
    expect(indicator(0)).not.toHaveAttribute('aria-current');
    rerender(
      <WorkflowStep
        data-testid="wf"
        steps={makeSteps()}
        currentStep={1}
        labels={{ step: (n, title) => `Etapa ${n}: ${title}`, progress: (n, total) => `Etapa ${n} de ${total}` }}
      />,
    );
    expect(indicator(0)).toHaveAttribute('aria-label', 'Etapa 1: Abrir comanda');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuetext', 'Etapa 2 de 4: Pedido');
  });

  it('is no button, no tab stop and never aria-disabled when not interactive', () => {
    render(<WorkflowStep data-testid="wf" steps={makeSteps()} disabled />);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(indicator(0)).not.toHaveAttribute('tabindex');
    expect(indicator(0)).not.toHaveAttribute('aria-disabled');
  });

  it('makes each indicator a button in the tab order that a press activates', () => {
    const onStepClick = vi.fn();
    render(<WorkflowStep data-testid="wf" steps={makeSteps()} currentStep={1} interactive onStepClick={onStepClick} />);
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(4);
    for (const button of buttons) expect(button).toHaveAttribute('tabindex', '0');
    expect(screen.getByTestId('wf-content-0')).not.toHaveAttribute('tabindex');

    // react-native-web draws role="button" as a <button>, which the browser itself presses on Enter and
    // Space (jsdom does not; harness/native/tests/workflow-step.spec.ts presses them in Chromium).
    for (const button of buttons) {
      expect(button.tagName).toBe('BUTTON');
      expect(button).toHaveAttribute('type', 'button');
    }
    fireEvent.click(indicator(2));
    expect(onStepClick).toHaveBeenLastCalledWith(2, expect.objectContaining({ title: 'Pagamento', status: 'pending' }));

    expect(onStepClick).toHaveBeenCalledTimes(1);
  });

  it('takes a disabled workflow out of the tab order, says so, dims it and ignores a press', () => {
    const onStepClick = vi.fn();
    render(<WorkflowStep data-testid="wf" steps={makeSteps()} interactive disabled onStepClick={onStepClick} />);
    const first = indicator(0);
    expect(first).toHaveAttribute('tabindex', '-1');
    expect(first).toHaveAttribute('aria-disabled', 'true');
    expect(first).toHaveStyle({ opacity: '0.5' });
    expect(screen.getByTestId('wf-content-0')).toHaveStyle({ opacity: '0.5' });
    expect(first).toBeDisabled();
    fireEvent.click(first);
    expect(onStepClick).not.toHaveBeenCalled();
  });

  it('disables one step alone, leaving the others in reach', () => {
    const onStepClick = vi.fn();
    const steps = makeSteps().map((step, i) => (i === 2 ? { ...step, disabled: true } : step));
    render(<WorkflowStep data-testid="wf" steps={steps} interactive onStepClick={onStepClick} />);
    expect(indicator(2)).toHaveAttribute('tabindex', '-1');
    expect(indicator(2)).toHaveAttribute('aria-disabled', 'true');
    expect(indicator(1)).toHaveAttribute('tabindex', '0');
    expect(indicator(1)).not.toHaveAttribute('aria-disabled');
    fireEvent.click(indicator(2));
    expect(onStepClick).not.toHaveBeenCalled();
    fireEvent.click(indicator(1));
    expect(onStepClick).toHaveBeenCalledWith(1, expect.objectContaining({ title: 'Pedido' }));
  });

  it('points at a step that takes a press, never at its text or a disabled step', () => {
    const steps = makeSteps().map((step, i) => (i === 1 ? { ...step, disabled: true } : step));
    render(<WorkflowStep data-testid="wf" steps={steps} interactive />);
    expect(indicator(0)).toHaveStyle({ cursor: 'pointer' });
    expect(indicator(1)).not.toHaveStyle({ cursor: 'pointer' });
    expect(screen.getByTestId('wf-content-0')).not.toHaveStyle({ cursor: 'pointer' });
  });

  it('draws the keyboard ring in the step colour while focused, and takes it off on blur', async () => {
    vi.spyOn(Element.prototype, 'matches').mockReturnValue(true);
    render(<WorkflowStep data-testid="wf" steps={makeSteps()} interactive color="success" />);
    const first = indicator(0);
    expect(first.style.outlineWidth).toBe('0px');
    fireEvent.focusIn(first);
    await waitFor(() => expect(first.style.outlineWidth).toBe('2px'));
    expect(first.style.outlineOffset).toBe('2px');
    fireEvent.focusOut(first);
    await waitFor(() => expect(first.style.outlineWidth).toBe('0px'));
    expect(indicatorRing(light.palette.success.main, true)).toMatchObject({ outlineColor: light.palette.success.main, outlineWidth: 2 });
  });

  it('shows, in order, the error icon, the done icon, the step icon, the number, or nothing', () => {
    const icon = (id: string) => <View testID={id} />;
    const steps: WorkflowStepItem[] = [
      { title: 'A', status: 'error', icon: icon('own-0') },
      { title: 'B', status: 'completed', icon: icon('own-1') },
      { title: 'C', status: 'pending', icon: icon('own-2') },
      { title: 'D', status: 'pending' },
    ];
    const { rerender } = render(
      <WorkflowStep data-testid="wf" steps={steps} currentStep={2} showIcons errorIcon={icon('err')} completedIcon={icon('done')} />,
    );
    expect(indicator(0)).toContainElement(screen.getByTestId('err'));
    expect(indicator(1)).toContainElement(screen.getByTestId('done'));
    expect(indicator(2)).toContainElement(screen.getByTestId('own-2'));
    expect(indicator(3)).toHaveTextContent('4');
    rerender(<WorkflowStep data-testid="wf" steps={steps} currentStep={2} showNumbers={false} />);
    expect(indicator(3)).toBeEmptyDOMElement();
    expect(indicator(2)).toBeEmptyDOMElement();
  });

  it('keeps a declared error and derives the rest from currentStep', () => {
    const steps = makeSteps().map((step, i) => (i === 3 ? { ...step, status: 'error' as const } : step));
    render(<WorkflowStep data-testid="wf" steps={steps} currentStep={2} />);
    expect(indicator(0)).toHaveStyle({ backgroundColor: light.palette.primary.main });
    expect(indicator(2)).toHaveAttribute('aria-current', 'step');
    expect(indicator(3)).toHaveStyle({ backgroundColor: light.palette.danger.main });
  });

  it('paints a step per variant: filled current, hollow outlined current, rimless minimal', () => {
    const { rerender } = render(<WorkflowStep data-testid="wf" steps={makeSteps()} currentStep={1} variant="filled" />);
    expect(indicator(1)).toHaveStyle({ backgroundColor: light.palette.primary.main });
    rerender(<WorkflowStep data-testid="wf" steps={makeSteps()} currentStep={1} variant="outlined" />);
    expect(indicator(1)).toHaveStyle({ backgroundColor: light.palette.background.paper, borderTopWidth: '2px', borderTopColor: light.palette.primary.main });
    rerender(<WorkflowStep data-testid="wf" steps={makeSteps()} currentStep={1} variant="minimal" />);
    expect(indicator(1)).not.toHaveStyle({ borderTopWidth: '1px' });
    expect(screen.getByTestId('wf-connector-1')).toHaveStyle({ opacity: '0.6' });
    rerender(<WorkflowStep data-testid="wf" steps={makeSteps()} currentStep={1} />);
    expect(indicator(1)).toHaveStyle({ borderTopWidth: '1px', backgroundColor: light.palette.background.paper });
  });

  it('sizes the indicator per size step', () => {
    render(<WorkflowStep data-testid="wf" steps={makeSteps()} size="xl" />);
    expect(indicator(0)).toHaveStyle({ width: `${INDICATOR_SIZE.xl}px`, height: `${INDICATOR_SIZE.xl}px` });
  });

  it('reads danger from the theme and neutral off the grey ramp, as the web does', () => {
    expect(stepPaletteOf(light, 'danger')).toBe(light.palette.danger);
    expect(stepPaletteOf(light, 'neutral')).toEqual(neutralStepPalette(light));
    expect(stepPaletteOf(light, 'neutral').main).toBe(light.palette.grey[600]);
  });

  it('colours a connector by the step before it, and stands a vertical one under the row', () => {
    const done = connectorStyle(light, { isCompleted: true, orientation: 'horizontal', variant: 'default', color: 'primary' });
    expect(done).toMatchObject({ backgroundColor: light.palette.primary.main, height: 2, flex: 1 });
    const ahead = connectorStyle(dark, { isCompleted: false, orientation: 'vertical', variant: 'default', color: 'primary' });
    expect(ahead).toMatchObject({ backgroundColor: pendingFill(dark), position: 'absolute', top: '100%', width: 2 });
  });

  it('holds a pending digit at 4.5:1 or more at night', () => {
    render(
      <UiProvider theme={dark}>
        <WorkflowStep data-testid="wf" steps={makeSteps()} currentStep={0} />
      </UiProvider>,
    );
    const pending = indicator(2);
    const fill = pendingFill(dark);
    expect(pending).toHaveStyle({ backgroundColor: fill });
    const ink = getComputedStyle(pending.firstElementChild as Element).color;
    const painted = blend(fill, ink, decomposeColor(ink).values[3] ?? 1);
    expect(getContrastRatio(painted, fill)).toBeGreaterThanOrEqual(4.5);
  });

  it('cuts a long title and description to one line with an ellipsis, as the web does', () => {
    const title = 'Conferência do pedido da comanda com os itens servidos na mesa';
    const description = 'Cada item da comanda conferido com o que chegou à mesa';
    for (const orientation of ['horizontal', 'vertical'] as const) {
      const { unmount } = render(<WorkflowStep data-testid="wf" steps={[{ title, description, status: 'pending' }]} orientation={orientation} />);
      for (const line of [screen.getByText(title), screen.getByText(description)]) {
        expect(line).toHaveStyle({ whiteSpace: 'nowrap', textOverflow: 'ellipsis' });
      }
      unmount();
    }
    expect(contentStyle(light, 'horizontal', false)).toMatchObject({ minWidth: 0, flexShrink: 1 });
  });

  it('splits a horizontal row evenly between the text and the rule, as the web does', () => {
    expect(contentStyle(light, 'horizontal', false)).toMatchObject({ flexGrow: 1, flexShrink: 1, flexBasis: 0 });
    expect(connectorStyle(light, { isCompleted: false, orientation: 'horizontal', variant: 'default', color: 'primary' })).toMatchObject({ flex: 1 });
    expect(contentStyle(light, 'vertical', false)).not.toHaveProperty('flexBasis');
  });

  it('lets every indicator size answer a press 40px across, and draws it at its own size', () => {
    for (const [size, drawn] of Object.entries(INDICATOR_SIZE) as [keyof typeof INDICATOR_SIZE, number][]) {
      const reach = indicatorTapSlop(size) ?? 0;
      expect(drawn + 2 * reach).toBeGreaterThanOrEqual(40);
      expect(reach === 0 || drawn + 2 * reach === 40).toBe(true);
    }
    expect(indicatorTapSlop('xs')).toBe(10);
    render(<WorkflowStep data-testid="wf" steps={makeSteps()} size="xs" interactive />);
    expect(indicator(0)).toHaveStyle({ width: `${INDICATOR_SIZE.xs}px`, height: `${INDICATOR_SIZE.xs}px` });
  });

  it('passes a ref, a style and a view prop through to the bar', () => {
    const ref = React.createRef<View>();
    render(<WorkflowStep ref={ref} data-testid="wf" steps={makeSteps()} style={{ marginTop: 7 }} nativeID="flow" />);
    const bar = screen.getByRole('progressbar');
    expect(ref.current).toBe(bar);
    expect(bar).toHaveStyle({ marginTop: '7px' });
    expect(bar).toHaveAttribute('id', 'flow');
  });

  it('takes a line of its own in an inline form, as the web block does', () => {
    expect((WorkflowStep as InlineLevel).inlineLevel).toBe(false);
  });

  it('renders text children of a custom icon unharmed', () => {
    render(<WorkflowStep data-testid="wf" steps={[{ title: 'A', status: 'pending', icon: <Text>★</Text> }]} showIcons />);
    expect(indicator(0)).toHaveTextContent('★');
  });

  it('calls the newest onStepClick after a re-render', () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = render(<WorkflowStep data-testid="wf" steps={makeSteps()} interactive onStepClick={first} />);
    rerender(<WorkflowStep data-testid="wf" steps={makeSteps()} interactive onStepClick={second} />);
    act(() => {
      fireEvent.click(indicator(1));
    });
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });
});
