import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, Animated, Text } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ANIMATED_ICON_SIZES, MS_PER_SECOND, SURFACE_MOTIONS } from './AnimatedIcon.metrics';
import { AnimatedIcon } from './AnimatedIcon.native';
import type { AnimatedIconProps } from './AnimatedIcon.types.native';
import { Icon } from '../../../icons/Icon.native';
import { UiProvider } from '../../../provider/UiProvider.native';

const moveLess = (asked: boolean): void => void vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(asked);

type Run = [value: Animated.Value, config: Animated.TimingAnimationConfig];
const runs = (): Run[] => vi.mocked(Animated.timing).mock.calls as unknown as Run[];
const durations = (): number[] => runs().map(([, config]) => config.duration as number);

/** Draws it and lets the device answer about motion. */
async function draw(props: Partial<AnimatedIconProps> = {}) {
  const view = render(
    <UiProvider theme={{ mode: 'light' }}>
      <AnimatedIcon {...props}>{props.children ?? <Text>★</Text>}</AnimatedIcon>
    </UiProvider>,
  );
  await act(async () => {});
  return view;
}

const icon = (): HTMLElement => screen.getByRole('img', { name: /Animated|Pedido/ });
const ring = (): HTMLElement => icon().firstElementChild as HTMLElement;
const px = (value: number): string => `${value}px`;

describe('AnimatedIcon (native)', () => {
  beforeEach(() => {
    moveLess(false);
    vi.spyOn(Animated, 'timing');
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('is an image named for its motion, with no test id unless given one', async () => {
    const { container } = await draw();
    expect(icon().getAttribute('aria-label')).toBe('Animated none icon');
    expect(container.querySelectorAll('[data-testid]')).toHaveLength(0);
  });

  it('takes its own name and test id', async () => {
    await draw({ 'aria-label': 'Pedido pronto', dataTestId: 'pedido-icon' });
    expect(screen.getByTestId('pedido-icon').getAttribute('aria-label')).toBe('Pedido pronto');
  });

  it.each([
    ['xs', ANIMATED_ICON_SIZES.xs.ring],
    ['md', ANIMATED_ICON_SIZES.md.ring],
    ['xl', ANIMATED_ICON_SIZES.xl.ring],
  ] as const)('draws the %s ring %ipx wide', async (size, ring) => {
    await draw({ size });
    expect(icon().style.width).toBe(px(ring));
    expect(icon().style.height).toBe(px(ring));
  });

  it('answers a press through onPress or onClick', async () => {
    const onClick = vi.fn();
    await draw({ onClick });
    fireEvent.click(icon());
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('is reached by focus only when given a tab index', async () => {
    await draw({ tabIndex: 0 });
    expect(icon()).toHaveAttribute('tabindex', '0');
    cleanup();
    await draw();
    expect(icon()).toHaveAttribute('tabindex', '-1');
  });

  it('draws the house Icon at the glyph edge, in the icon colour unless it has its own', async () => {
    await draw({ size: 'lg', color: '#000000', children: <Icon name="ArrowUpward" /> });
    const glyph = screen.getByTestId('icon-ArrowUpward');
    expect(glyph.getAttribute('width')).toBe(String(ANIMATED_ICON_SIZES.lg.glyph));
    expect(glyph.getAttribute('fill')).toBe('#000000');
  });

  it('runs the motion over its duration after its delay', async () => {
    await draw({ variant: 'rotate', duration: 2, delay: 0.5 });
    expect(durations()).toContain(2 * MS_PER_SECOND);
  });

  it('runs a motion whose web keyframes take longer, longer', async () => {
    await draw({ variant: 'float', duration: 1 });
    expect(durations()).toContain(2 * MS_PER_SECOND);
  });

  it('runs no motion and no motion of its surfaces for none', async () => {
    await draw({ variant: 'none' });
    expect(runs()).toHaveLength(0);
  });

  it('runs the surface motion of a holographic icon', async () => {
    await draw({ variant: 'none', holographic: true });
    expect(durations()).toEqual([SURFACE_MOTIONS.float.seconds * MS_PER_SECOND]);
    expect(screen.getByTestId('animated-icon-holographic')).toBeTruthy();
  });

  it('draws the glow, the ripple and the surfaces it is asked for', async () => {
    await draw({ glow: true, ripple: true, glass: true, metallic: true, gradient: true });
    for (const id of ['glow', 'ripple', 'glass', 'metallic', 'gradient']) {
      expect(screen.getByTestId(`animated-icon-${id}`)).toBeTruthy();
    }
  });

  it('draws the chosen shadow, and the metallic shadow over it', async () => {
    await draw({ shadow: 'elevated' });
    const chosen = getComputedStyle(ring()).boxShadow;
    expect(chosen).not.toBe('');
    cleanup();
    await draw({ shadow: 'elevated', metallic: true });
    expect(getComputedStyle(ring()).boxShadow).not.toBe(chosen);
    cleanup();
    await draw({ shadow: 'none' });
    expect(getComputedStyle(ring()).boxShadow).toBe('');
  });

  it('stands still for a person who asked for less motion, with no ripple', async () => {
    moveLess(true);
    await draw({ variant: 'bounce', ripple: true, glow: true, neon: true });
    expect(runs()).toHaveLength(0);
    expect(screen.queryAllByTestId('animated-icon-ripple')).toHaveLength(0);
    expect(screen.getByTestId('animated-icon-glow')).toBeTruthy();
  });

  it('runs a single lap when loop is false, and loops otherwise', async () => {
    const loop = vi.spyOn(Animated, 'loop');
    await draw({ variant: 'rotate', loop: false });
    expect(loop).not.toHaveBeenCalled();
    cleanup();
    await draw({ variant: 'rotate' });
    expect(loop).toHaveBeenCalled();
  });
});
