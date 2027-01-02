import { act, render, screen } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, Animated, Text } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AnimatedIcon } from './AnimatedIcon.native';
import type { AnimatedIconProps } from './AnimatedIcon.types.native';
import { UiProvider } from '../../../provider/UiProvider.native';

const moveLess = (asked: boolean): void => void vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(asked);

async function draw(props: Partial<AnimatedIconProps> = {}): Promise<HTMLElement> {
  render(
    <UiProvider>
      <AnimatedIcon variant="ringing" size="content" duration={2.2} dataTestId="moving" {...props}>
        <Text>12 min</Text>
      </AnimatedIcon>
    </UiProvider>,
  );
  await act(async () => {});
  return screen.getByTestId(props.dataTestId ?? 'moving');
}

describe('AnimatedIcon size="content" (native)', () => {
  beforeEach(() => {
    vi.spyOn(Animated, 'timing');
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('turns what it holds over the lap asked for, and gives it no size', async () => {
    moveLess(false);
    const moving = await draw();
    expect(vi.mocked(Animated.timing).mock.calls.map(([, config]) => config.duration)).toEqual([2200]);
    expect(moving.style.transform).toMatch(/^rotate\(/);
    expect(moving.style.width).toBe('');
    expect(moving.textContent).toBe('12 min');
  });

  it('stands still for a person who asked for less motion', async () => {
    moveLess(true);
    const moving = await draw();
    expect(Animated.timing).not.toHaveBeenCalled();
    expect(moving.style.transform).toBe('');
  });

  it('fades for a motion that fades, and draws nothing for none', async () => {
    moveLess(false);
    expect((await draw({ variant: 'fadeInOut' })).style.opacity).toBe('0.3');
    const still = await draw({ variant: 'none', dataTestId: 'still' });
    expect([still.style.opacity, still.style.transform]).toEqual(['', '']);
  });

  it('has a role only when it is named', async () => {
    moveLess(false);
    expect(await draw()).not.toHaveAttribute('role');
    expect(await draw({ dataTestId: 'named', 'aria-label': 'Atrasado' })).toBe(screen.getByRole('img', { name: 'Atrasado' }));
  });
});
