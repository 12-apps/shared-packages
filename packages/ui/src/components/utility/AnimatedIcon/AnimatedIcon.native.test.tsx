import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, Animated, Platform, Text } from 'react-native';
import Svg from 'react-native-svg';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { metallicGreys } from './AnimatedIcon.base';
import { ANIMATED_ICON_SIZES, HOLOGRAPHIC, HOLOGRAPHIC_STOPS, MS_PER_SECOND, SURFACE_MOTIONS } from './AnimatedIcon.metrics';
import { AnimatedIcon } from './AnimatedIcon.native';
import type { AnimatedIconProps } from './AnimatedIcon.types.native';
import { Icon } from '../../../icons/Icon.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { blend, getContrastRatio, hexToRgb } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';

const moveLess = (asked: boolean): void => void vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(asked);

type Run = [value: Animated.Value, config: Animated.TimingAnimationConfig];
const runs = (): Run[] => vi.mocked(Animated.timing).mock.calls as unknown as Run[];
const durations = (): number[] => runs().map(([, config]) => config.duration as number);
const drivers = (): Array<boolean | undefined> => runs().map(([, config]) => config.useNativeDriver);

/** The renderer's own platform, put back after each test; a test may stand on a device's, where the native driver runs. */
const RENDERER_OS = Platform.OS;
const setOs = (os: typeof Platform.OS): void => void Object.defineProperty(Platform, 'OS', { value: os, configurable: true, writable: true });
const onDevice = (os: 'ios' | 'android'): void => setOs(os);
/** Every face whose own motion runs beside the chosen one, on each device. */
const DEVICE_FACES = (['ios', 'android'] as const).flatMap((os) =>
  [{ gradient: true }, { metallic: true }, { neon: true }, { holographic: true }].map((face) => [os, face] as const),
);

type Mode = 'light' | 'dark';

/** The holographic face's stops, from the one list both renderers draw. */
const holographicColours = (palette: ReturnType<typeof createUiTheme>['palette']): string[] => HOLOGRAPHIC_STOPS.map((role) => palette[role].main);

function Drawn({ mode = 'light', ...props }: Partial<AnimatedIconProps> & { mode?: Mode }): React.JSX.Element {
  return (
    <UiProvider theme={{ mode }}>
      <AnimatedIcon {...props}>{props.children ?? <Text>★</Text>}</AnimatedIcon>
    </UiProvider>
  );
}

/** Draws it, lets the device answer about motion, and hands back a way to draw it again with other props. */
async function draw(props: Partial<AnimatedIconProps> & { mode?: Mode } = {}) {
  const view = render(<Drawn {...props} />);
  await act(async () => {});
  const set = async (next: Partial<AnimatedIconProps>) => {
    view.rerender(<Drawn {...props} {...next} />);
    await act(async () => {});
  };
  return { ...view, set };
}

const icon = (): HTMLElement => screen.getByLabelText(/Animated|Pedido/);
const ring = (): HTMLElement => icon().firstElementChild as HTMLElement;
const px = (value: number): string => `${value}px`;
/** The ink a glyph is drawn in: its `color` attribute, else its computed colour. */
function inkOf(testId: string): string {
  const inked = screen.getByTestId(testId);
  return inked.getAttribute('color') ?? getComputedStyle(inked).color;
}

/**
 * An icon as MUI's `createSvgIcon` ships one: `memo(forwardRef(render))`, the
 * `SvgIcon` flag on the inner render only, a DOM svg drawn in `currentColor`
 * and sized by its style.
 */
function muiRender({ style }: { style?: React.CSSProperties }, ref: React.Ref<SVGSVGElement>): React.JSX.Element {
  return <svg ref={ref} data-testid="mui-glyph" fill="currentColor" style={{ width: 24, height: 24, ...style }} />;
}
muiRender.muiName = 'SvgIcon';
const MuiLike = React.memo(React.forwardRef(muiRender));

describe('AnimatedIcon (native)', () => {
  beforeEach(() => {
    moveLess(false);
    vi.spyOn(Animated, 'timing');
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    setOs(RENDERER_OS);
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

  it('is a button, keeping its name, when it answers a press', async () => {
    await draw({ 'aria-label': 'Atualizar pedidos', onPress: vi.fn() });
    expect(screen.getByRole('button', { name: 'Atualizar pedidos' })).toBeTruthy();
    expect(screen.queryAllByRole('img')).toHaveLength(0);
  });

  it('is a plain image, never announced as disabled, when it answers nothing', async () => {
    await draw();
    expect(screen.getByRole('img', { name: 'Animated none icon' })).toBe(icon());
    expect(icon()).not.toHaveAttribute('aria-disabled');
    expect(icon()).not.toHaveAttribute('disabled');
    expect(icon()).not.toHaveAttribute('tabindex');
  });

  it('is reached by focus only when given a tab index', async () => {
    await draw({ tabIndex: 0 });
    expect(icon()).toHaveAttribute('tabindex', '0');
    expect(icon()).not.toHaveAttribute('aria-disabled');
    cleanup();
    await draw();
    expect(icon()).not.toHaveAttribute('tabindex', '0');
  });

  it('draws the house Icon at the glyph edge, in the icon colour unless it has its own', async () => {
    await draw({ size: 'lg', color: '#000000', children: <Icon name="ArrowUpward" /> });
    const glyph = screen.getByTestId('icon-ArrowUpward');
    expect(glyph.getAttribute('width')).toBe(String(ANIMATED_ICON_SIZES.lg.glyph));
    expect(glyph.getAttribute('fill')).toBe('#000000');
  });

  it.each([
    ['an SVG', <Svg key="svg" testID="svg-glyph" viewBox="0 0 24 24" />],
    ['an MUI icon', <MuiLike key="mui" />],
  ])('sizes %s glyph to the glyph edge, as the web does', async (_, glyph) => {
    await draw({ size: 'lg', children: glyph });
    const drawn = screen.getByTestId(glyph.key === 'svg' ? 'svg-glyph' : 'mui-glyph');
    expect(getComputedStyle(drawn).width).toBe(px(ANIMATED_ICON_SIZES.lg.glyph));
    expect(getComputedStyle(drawn).height).toBe(px(ANIMATED_ICON_SIZES.lg.glyph));
  });

  it('inks an MUI or SVG glyph drawn in currentColor, unless it brings its own colour', async () => {
    const { palette } = createUiTheme({ mode: 'light' });
    const rgb = (hex: string): string => {
      cleanup();
      const probe = render(<div data-testid="probe" style={{ color: hex }} />);
      const value = getComputedStyle(probe.getByTestId('probe')).color;
      cleanup();
      return value;
    };
    const primary = rgb(palette.primary.main);
    await draw({ children: <MuiLike /> });
    expect(inkOf('mui-glyph')).toBe(primary);
    cleanup();
    await draw({ children: <MuiLike style={{ color: '#123456' }} /> });
    expect(inkOf('mui-glyph')).toBe(rgb('#123456'));
    cleanup();
    await draw({ children: <Svg testID="svg-glyph" viewBox="0 0 24 24" /> });
    expect(inkOf('svg-glyph')).toBe(palette.primary.main);
  });

  it('inks an MUI glyph in the colour the icon is given, as the neon story draws its Bolt', async () => {
    const probe = render(<div data-testid="probe" style={{ color: '#006064' }} />);
    const cyan = getComputedStyle(probe.getByTestId('probe')).color;
    cleanup();
    await draw({ neon: true, color: '#006064', children: <MuiLike /> });
    expect(inkOf('mui-glyph')).toBe(cyan);
  });

  it.each(['light', 'dark'] as const)('draws the glyph in the ink of a gradient or metallic face, %s', async (mode) => {
    const { palette } = createUiTheme({ mode });
    const fillOf = async (flags: Partial<AnimatedIconProps>): Promise<string> => {
      cleanup();
      await draw({ mode, ...flags, children: <Icon name="ArrowUpward" /> });
      return screen.getByTestId('icon-ArrowUpward').getAttribute('fill') as string;
    };
    const faces = [
      [{ gradient: true }, [palette.primary.main, palette.secondary.main]],
      [{ metallic: true }, metallicGreys(createUiTheme({ mode }))],
      [{ gradient: true, metallic: true }, [palette.primary.main, palette.secondary.main]],
    ] as const;
    for (const [flags, fills] of faces) {
      const ink = await fillOf(flags);
      for (const fill of fills) expect(getContrastRatio(ink, fill)).toBeGreaterThanOrEqual(3);
    }
    expect(await fillOf({})).toBe(palette.primary.main);
    const own = { gradient: true, color: '#123456' };
    for (const end of [palette.primary.main, palette.secondary.main]) expect(getContrastRatio(await fillOf(own), end)).toBeGreaterThanOrEqual(3);
  });

  it.each(['light', 'dark'] as const)('paints the holographic stops the web gradient draws, at its offsets, %s', async (mode) => {
    const { palette } = createUiTheme({ mode });
    await draw({ mode, holographic: true });
    const painted = [...screen.getByTestId('animated-icon-holographic').querySelectorAll('stop')].map((stop) => [stop.getAttribute('stop-color'), stop.getAttribute('offset')]);
    expect(painted).toEqual([
      [palette.primary.main, '0'],
      [palette.secondary.main, '0.25'],
      [palette.danger.main, '0.5'],
      [palette.warning.main, '0.75'],
      [palette.primary.main, '1'],
    ]);
  });

  it.each(['light', 'dark'] as const)(
    'draws a holographic face over an opaque paper disc, under glass or not, glow or not, and its glyph reads 3:1 on the wash over that paper, %s',
    async (mode) => {
      const { palette } = createUiTheme({ mode });
      for (const [glass, glow] of [[false, false], [false, true], [true, false], [true, true]] as const) {
        cleanup();
        await draw({ mode, holographic: true, glass, glow, children: <Icon name="ArrowUpward" /> });
        const disc = screen.getByTestId('animated-icon-paper');
        expect(hexToRgb(palette.background.paper)).toBe(getComputedStyle(disc).backgroundColor);
        // Painted before the glass and the wash, and over the glow's halo when there is one.
        const after = (first: HTMLElement, next: HTMLElement): boolean => Boolean(first.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING);
        expect(after(disc, screen.getByTestId('animated-icon-holographic'))).toBe(true);
        if (glass) expect(after(disc, screen.getByTestId('animated-icon-glass'))).toBe(true);
        if (glow) expect(after(screen.getByTestId('animated-icon-glow'), disc)).toBe(true);
        const ink = screen.getByTestId('icon-ArrowUpward').getAttribute('fill') as string;
        expect(ink).not.toBe(palette.background.paper);
        for (const stop of holographicColours(palette)) {
          expect(getContrastRatio(ink, blend(palette.background.paper, stop, HOLOGRAPHIC.opacity))).toBeGreaterThanOrEqual(3);
        }
      }
    },
  );

  it.each([
    { holographic: true, gradient: true },
    { holographic: true, metallic: true },
    { holographic: true, glass: true, gradient: true },
    { holographic: true, glass: true, metallic: true },
    { gradient: true },
    { metallic: true },
    { glass: true },
    {},
  ])('paints no paper disc under a %o face', async (face) => {
    await draw(face);
    expect(screen.queryAllByTestId('animated-icon-paper')).toHaveLength(0);
  });

  it.each([
    {},
    { holographic: true },
    { holographic: true, glass: true },
    { holographic: true, glass: true, glow: true },
    { holographic: true, glass: true, color: '#123456' },
    { holographic: true, glass: true, gradient: true },
  ])('draws its glyph once, mounting the child once, on a %o face', async (face) => {
    const mounts = vi.fn();
    function Counted(): React.JSX.Element {
      React.useEffect(() => mounts(), []);
      return <Text testID="counted">★</Text>;
    }
    await draw({ ...face, children: <Counted /> });
    expect(mounts).toHaveBeenCalledTimes(1);
    expect(screen.getAllByTestId('counted')).toHaveLength(1);
    cleanup();
    await draw({ ...face, children: <Text>✦</Text> });
    expect(screen.getAllByText('✦')).toHaveLength(1);
    cleanup();
    await draw({ ...face, children: <Icon name="ArrowUpward" color="#ff0000" /> });
    expect(screen.getAllByTestId('icon-ArrowUpward')).toHaveLength(1);
  });

  it('runs the motion over its duration after its delay', async () => {
    const delay = vi.spyOn(Animated, 'delay');
    await draw({ variant: 'rotate', duration: 2, delay: 0.5 });
    expect(durations()).toContain(2 * MS_PER_SECOND);
    expect(delay).toHaveBeenCalledWith(0.5 * MS_PER_SECOND);
  });

  it('stops its motion when it leaves the screen', async () => {
    const sequence = Animated.sequence;
    const stops: Array<() => void> = [];
    vi.spyOn(Animated, 'sequence').mockImplementation((parts) => {
      const run = sequence(parts);
      const stop = vi.fn(run.stop);
      run.stop = stop;
      stops.push(stop);
      return run;
    });
    const { unmount } = await draw({ variant: 'rotate' });
    expect(stops.length).toBeGreaterThan(0);
    unmount();
    for (const stop of stops) expect(stop).toHaveBeenCalled();
  });

  it('keeps its ripple running through a parent re-render', async () => {
    const { set } = await draw({ variant: 'none', ripple: true });
    const before = runs().length;
    expect(before).toBeGreaterThan(0);
    await set({ 'aria-label': 'Pedido novo' });
    expect(runs()).toHaveLength(before);
  });

  it.each([true, false])('starts over when the variant changes, loop %s', async (loop) => {
    const { set } = await draw({ variant: 'pulse', loop });
    const before = runs().length;
    await set({ variant: 'shake' });
    expect(runs().length).toBeGreaterThan(before);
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

  it.each(DEVICE_FACES)('on %s, drives morph and the motion of a %o face on one driver, the JavaScript one', async (os, face) => {
    onDevice(os);
    await draw({ variant: 'morph', ...face });
    expect(drivers()).toEqual([false, false]);
  });

  it.each(DEVICE_FACES)('on %s, keeps the native driver for a motion with no corner and the motion of a %o face', async (os, face) => {
    onDevice(os);
    await draw({ variant: 'pulse', ...face });
    expect(drivers()).toEqual([true, true]);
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
