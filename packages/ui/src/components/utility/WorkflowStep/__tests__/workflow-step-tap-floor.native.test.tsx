/**
 * The native WorkflowStep indicator's press area (`hitSlop`): every size an
 * interactive bar draws under the phone's 40px floor reaches it, and the
 * circle itself keeps its size.
 */
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TAP_FLOOR_PX } from '../../../../platform/tap-reach';
import { WorkflowStep } from '../WorkflowStep.native';
import { INDICATOR_SIZE } from '../WorkflowStep.metrics';
import type { WorkflowStepItem } from '../WorkflowStep.types.native';

const pressed: Array<Record<string, unknown>> = [];

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const Pressable = React.forwardRef<unknown, Record<string, unknown>>((props, ref) => {
    pressed.push(props);
    return React.createElement(actual.Pressable as React.ElementType, { ...props, ref });
  });
  return { ...actual, Pressable };
});

afterEach(() => {
  pressed.length = 0;
});

const steps = (): WorkflowStepItem[] => [
  { title: 'Abrir comanda', status: 'pending' },
  { title: 'Fechar', status: 'pending' },
];

const slopOf = (testID: string): unknown => pressed.filter((props) => props.testID === testID).at(-1)?.hitSlop;

describe('WorkflowStep tap floor (native)', () => {
  it('reaches 40px through the press area of every indicator size, and draws the circle at its own size', () => {
    for (const [size, drawn] of Object.entries(INDICATOR_SIZE) as [keyof typeof INDICATOR_SIZE, number][]) {
      const { unmount } = render(<WorkflowStep data-testid={`wf-${size}`} steps={steps()} size={size} interactive onStepClick={() => undefined} />);
      const reach = slopOf(`wf-${size}-indicator-0`);
      expect(typeof reach).toBe('number');
      expect(drawn + 2 * (reach as number)).toBeGreaterThanOrEqual(TAP_FLOOR_PX);
      expect(screen.getByTestId(`wf-${size}-indicator-0`)).toHaveStyle({ width: `${drawn}px`, height: `${drawn}px` });
      unmount();
    }
  });

  it('reaches 10px past an xs circle, the widest stretch', () => {
    render(<WorkflowStep data-testid="wf" steps={steps()} size="xs" interactive onStepClick={() => undefined} />);
    expect(slopOf('wf-indicator-0')).toBe((TAP_FLOOR_PX - INDICATOR_SIZE.xs) / 2);
  });
});
