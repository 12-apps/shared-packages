/**
 * The press area of a pressable AnimatedIcon (`hitSlop`) reaches the 40px tap
 * floor around a smaller ring, with no pixel of the ring changed; an icon that
 * answers no press gets none.
 */
import { act, cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Text } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ANIMATED_ICON_SIZES } from './AnimatedIcon.metrics';
import { AnimatedIcon } from './AnimatedIcon.native';
import type { AnimatedIconProps } from './AnimatedIcon.types.native';
import { TAP_FLOOR_PX } from '../../../platform/tap-reach';
import { UiProvider } from '../../../provider/UiProvider.native';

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
  cleanup();
  pressed.length = 0;
});

async function draw(props: Partial<AnimatedIconProps>): Promise<void> {
  render(
    <UiProvider theme={{ mode: 'light' }}>
      <AnimatedIcon variant="none" dataTestId="reach" {...props}>
        <Text>★</Text>
      </AnimatedIcon>
    </UiProvider>,
  );
  await act(async () => {});
}

const slop = (): unknown => pressed.filter((props) => props.testID === 'reach').at(-1)?.hitSlop;

describe('AnimatedIcon tap reach (native)', () => {
  it.each([
    ['xs', ANIMATED_ICON_SIZES.xs.ring],
    ['sm', ANIMATED_ICON_SIZES.sm.ring],
    ['md', ANIMATED_ICON_SIZES.md.ring],
  ] as const)('reaches the floor through the press area of a pressable %s ring of %i px, the ring unchanged', async (size, ring) => {
    await draw({ size, onPress: vi.fn() });
    expect(ring + 2 * (slop() as number)).toBeGreaterThanOrEqual(TAP_FLOOR_PX);
    expect(screen.getByTestId('reach').style.width).toBe(`${ring}px`);
  });

  it('adds no press area to a ring already past the floor', async () => {
    await draw({ size: 'lg', onPress: vi.fn() });
    expect(slop()).toBe(0);
  });

  it('adds none to an icon only reached by focus, and draws no pressable for a still one', async () => {
    await draw({ tabIndex: 0 });
    expect(slop()).toBeUndefined();
    cleanup();
    const before = pressed.length;
    await draw({});
    expect(pressed).toHaveLength(before);
  });
});
