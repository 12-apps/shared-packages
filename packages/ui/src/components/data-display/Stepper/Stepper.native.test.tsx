import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { circleStyle, connectorStyle, Stepper } from './Stepper.native';
import { CIRCLE_SIZE } from './Stepper.metrics';
import type { Step } from './Stepper.types.native';
import { createUiTheme } from '../../../tokens/theme';

/** Rendered through react-native-web: `testID` is `data-testid`, `role` is the DOM role. */
const theme = createUiTheme();

/** A fresh list per call, so no test shares state with another. */
const makeSteps = (): Step[] => [
  { id: 'pin', label: 'PIN da loja' },
  { id: 'weighing', label: 'Pesagem', optional: true },
  { id: 'stations', label: 'Estações', description: 'Uma por balança' },
];

describe('Stepper (native)', () => {
  it('is a list of steps, each with its circle, its label and a connector between', () => {
    render(<Stepper steps={makeSteps()} activeId="weighing" completed={new Set(['pin'])} />);
    expect(screen.getByTestId('stepper-container')).toHaveAttribute('role', 'list');
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByTestId('stepper-connector-0')).toBeInTheDocument();
    expect(screen.getByTestId('stepper-connector-1')).toBeInTheDocument();
    expect(screen.queryAllByTestId('stepper-connector-2')).toHaveLength(0);
    expect(screen.getByTestId('stepper-step-label-2')).toHaveTextContent('Uma por balança');
  });

  it('names each circle with its number, its label and its state, as the web does', () => {
    render(<Stepper steps={makeSteps()} activeId="weighing" completed={new Set(['pin'])} />);
    expect(screen.getByRole('button', { name: 'Step 1: PIN da loja (completed)' })).toBeInTheDocument();
    const current = screen.getByRole('button', { name: 'Step 2: Pesagem (optional) (current)' });
    expect(current).toHaveAttribute('aria-current', 'step');
    expect(screen.getByRole('button', { name: 'Step 3: Estações' })).toBeInTheDocument();
  });

  it('marks a completed step with the check icon under the web icon test id', () => {
    render(<Stepper steps={makeSteps()} activeId="weighing" completed={new Set(['pin'])} />);
    const check = screen.getByTestId('CheckCircleIcon');
    expect(screen.getByTestId('stepper-step-icon-0')).toContainElement(check);
    expect(screen.getAllByTestId('CheckCircleIcon')).toHaveLength(1);
  });

  it('takes the host words for the names', () => {
    render(
      <Stepper
        steps={makeSteps()}
        activeId="pin"
        labels={{ step: (n, label) => `Passo ${n}: ${label}`, current: 'atual', optional: 'opcional', completed: 'feito' }}
      />,
    );
    expect(screen.getByRole('button', { name: 'Passo 1: PIN da loja (atual)' })).toBeInTheDocument();
  });

  it('non-linear: a press on another step moves there; linear: the current step does not answer', () => {
    const onStepChange = vi.fn();
    const { unmount } = render(<Stepper steps={makeSteps()} activeId="pin" variant="non-linear" onStepChange={onStepChange} />);
    fireEvent.click(screen.getByTestId('stepper-step-icon-2'));
    expect(onStepChange).toHaveBeenCalledWith('stations');
    unmount();

    const onLinear = vi.fn();
    render(<Stepper steps={makeSteps()} activeId="weighing" completed={new Set(['pin'])} clickable onStepChange={onLinear} />);
    fireEvent.click(screen.getByTestId('stepper-step-icon-1'));
    expect(onLinear).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('stepper-step-icon-0'));
    expect(onLinear).toHaveBeenCalledWith('pin');
  });

  it('a disabled step is announced disabled and never answers', () => {
    const onStepChange = vi.fn();
    const steps: Step[] = makeSteps().map((s) => (s.id === 'stations' ? { ...s, disabled: true } : s));
    render(<Stepper steps={steps} activeId="pin" variant="non-linear" onStepChange={onStepChange} />);
    const disabled = screen.getByTestId('stepper-step-icon-2');
    expect(disabled).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(disabled);
    expect(onStepChange).not.toHaveBeenCalled();
  });

  it('draws a custom connector when the host passes one', () => {
    render(
      <Stepper steps={makeSteps()} activeId="pin" renderConnector={(from, to) => <React.Fragment key={from.id}>{`${from.id}>${to.id}`}</React.Fragment>} />,
    );
    expect(screen.getByTestId('stepper-step-0')).toHaveTextContent('pin>weighing');
  });

  it('lights done and current circles in primary, the rest on the grey track, at the size stop', () => {
    expect(circleStyle(theme, 'md', true, false).backgroundColor).toBe(theme.palette.primary.main);
    expect(circleStyle(theme, 'md', false, false).backgroundColor).toBe(theme.palette.grey[300]);
    expect(circleStyle(theme, 'sm', true, true).backgroundColor).toBe(theme.palette.grey[300]);
    expect(circleStyle(theme, 'sm', false, false).width).toBe(CIRCLE_SIZE.sm);
    expect(connectorStyle(theme, 'horizontal', true, 'md')).toMatchObject({ height: 2, marginTop: 23, backgroundColor: theme.palette.primary.main });
    expect(connectorStyle(theme, 'vertical', false, 'md')).toMatchObject({ width: 2, height: 32 });
  });

  it('takes the test id under any of its spellings', () => {
    render(<Stepper steps={makeSteps()} activeId="pin" dataTestId="scale-steps" />);
    expect(screen.getByTestId('scale-steps')).toHaveAttribute('role', 'list');
  });
});
