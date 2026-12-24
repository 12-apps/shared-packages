import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, Text, type ScrollView, type View } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SIDEBAR_NATIVE_THEME } from './Sidebar.metrics';
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader } from './Sidebar.native';
import type { SidebarProps } from './Sidebar.types.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { alpha } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';

type Drawn = Record<string, unknown>;
const { scrollers } = vi.hoisted(() => ({ scrollers: [] as Drawn[] }));

// react-native-web drops the props only a device reads, so the scroller's are kept here.
vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const Scroller = React.forwardRef<unknown, Drawn>((props, ref) => {
    scrollers.push(props);
    return React.createElement(actual.ScrollView as React.ElementType, { ...props, ref });
  });
  Scroller.displayName = 'ScrollView';
  return { ...actual, ScrollView: Scroller };
});

const { palette, zIndex } = createUiTheme({ mode: 'light' });
const night = createUiTheme({ mode: 'dark' });

const draw = (props: Partial<SidebarProps> = {}) =>
  render(
    <Sidebar {...props}>
      <Text>corpo</Text>
    </Sidebar>,
  );
const root = (): HTMLElement => screen.getByTestId('sidebar');
const styleOf = (element: HTMLElement): CSSStyleDeclaration => window.getComputedStyle(element);
/** A colour as the DOM writes it, for comparing with a computed one. */
const asCss = (color: string): string => {
  const probe = document.createElement('i');
  probe.style.color = color;
  return probe.style.color;
};

/** Lets the device's motion setting settle. */
const settle = async (): Promise<void> => {
  await act(async () => undefined);
};
const motion = (reduced: boolean) => vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reduced);

beforeEach(() => {
  scrollers.length = 0;
  motion(true);
});
afterEach(() => vi.restoreAllMocks());

describe('Sidebar (native): width', () => {
  it.each<[string, Partial<SidebarProps>, string]>([
    ['280 by default', {}, '280px'],
    ['the width asked for', { width: 200 }, '200px'],
    ['a number of 1 or less as a fraction of the parent', { width: 0.5 }, '50%'],
    ['1 as the whole parent', { width: 1 }, '100%'],
    ['0 as nothing', { width: 0 }, '0px'],
    ['64 collapsed', { variant: 'collapsible', open: false }, '64px'],
    ['the collapsed width asked for', { variant: 'collapsible', open: false, collapsedWidth: 56 }, '56px'],
    ['280 for an open collapsible', { variant: 'collapsible', collapsedWidth: 56 }, '280px'],
    ['the open width for a variant that does not collapse', { variant: 'fixed', open: false }, '280px'],
  ])('draws %s', async (_name, props, width) => {
    draw(props);
    await settle();
    expect(styleOf(root()).width).toBe(width);
  });
});

describe('Sidebar (native): looks', () => {
  it('is a column as tall as its parent that clips what is wider', async () => {
    draw();
    await settle();
    expect(styleOf(root())).toMatchObject({ height: '100%', overflowX: 'hidden', flexDirection: 'column' });
  });

  it('draws a fixed sidebar on the left on paper, with its line on the right edge', async () => {
    draw();
    await settle();
    expect(styleOf(root())).toMatchObject({
      backgroundColor: asCss(palette.background.paper),
      borderRightWidth: '1px',
      borderRightColor: asCss(palette.divider),
      borderLeftWidth: '0px',
    });
  });

  it('draws a fixed sidebar on the right on paper, with its line on the left edge', async () => {
    draw({ position: 'right' });
    await settle();
    expect(styleOf(root())).toMatchObject({
      backgroundColor: asCss(palette.background.paper),
      borderLeftWidth: '1px',
      borderLeftColor: asCss(palette.divider),
      borderRightWidth: '0px',
    });
  });

  it.each([['light', createUiTheme({ mode: 'light' })], ['dark', night]] as const)(
    'covers the page under floating with the paper of the %s theme',
    async (_mode, theme) => {
      render(
        <UiProvider theme={theme}>
          <Sidebar variant="floating">{null}</Sidebar>
        </UiProvider>,
      );
      await settle();
      expect(styleOf(root()).backgroundColor).toBe(asCss(theme.palette.background.paper));
    },
  );

  it('lets `style` win over the ground of floating', async () => {
    draw({ variant: 'floating', style: { backgroundColor: 'rgb(1, 2, 3)' } });
    await settle();
    expect(styleOf(root()).backgroundColor).toBe('rgb(1, 2, 3)');
  });

  it('takes the ground and the line from the dark theme', async () => {
    render(
      <UiProvider theme={night}>
        <Sidebar>{null}</Sidebar>
      </UiProvider>,
    );
    await settle();
    expect(styleOf(root()).backgroundColor).toBe(asCss(night.palette.background.paper));
    expect(styleOf(root()).borderRightColor).toBe(asCss(night.palette.divider));
  });

  it('draws collapsible with no ground and no line, at full height', async () => {
    draw({ variant: 'collapsible' });
    await settle();
    expect(styleOf(root())).toMatchObject({ height: '100%', borderRightWidth: '0px' });
    expect(styleOf(root()).backgroundColor).not.toBe(asCss(palette.background.paper));
  });

  it.each(['left', 'right'] as const)('floats 16px from the top, the bottom and the %s', async (position) => {
    draw({ variant: 'floating', position });
    await settle();
    const style = styleOf(root());
    expect(style).toMatchObject({ position: 'absolute', top: '16px', bottom: '16px', borderTopLeftRadius: '16px' });
    expect(style[position]).toBe('16px');
    expect(style[position === 'left' ? 'right' : 'left']).not.toBe('16px');
    expect(style.height).not.toBe('100%');
    expect(style.zIndex).toBe(String(zIndex.drawer));
    expect(style.boxShadow.replaceAll(' ', '')).toBe(SIDEBAR_NATIVE_THEME.floatingShadow.replaceAll(' ', ''));
  });

  it('draws glass as a wash, a hairline of the primary and a shadow', async () => {
    draw({ variant: 'glass' });
    await settle();
    const style = styleOf(root());
    expect(style).toMatchObject({
      height: '100%',
      backgroundColor: asCss(alpha(palette.background.paper, 0.1)),
      borderLeftWidth: '1px',
      borderTopColor: asCss(alpha(palette.primary.main, 0.2)),
    });
    expect(style.boxShadow).toMatch(/0px 8px 32px/);
    expect(style.boxShadow).toMatch(/rgba\(0, ?0, ?0, ?0\.10?\)/);
  });

  it('lets `style` win over the look', async () => {
    draw({ style: { backgroundColor: 'rgb(1, 2, 3)', width: 100 } });
    await settle();
    expect(styleOf(root()).backgroundColor).toBe('rgb(1, 2, 3)');
    expect(styleOf(root()).width).toBe('100px');
  });
});

describe('Sidebar (native): the glide', () => {
  const sidebar = (props: Partial<SidebarProps>) => (
    <Sidebar variant="collapsible" {...props}>
      {null}
    </Sidebar>
  );

  it('glides between the two widths with the web`s time, and ends on the new one', async () => {
    motion(false);
    const view = render(sidebar({ open: true }));
    await settle();
    const timing = vi.spyOn(Animated, 'timing');
    view.rerender(sidebar({ open: false }));
    expect(timing).toHaveBeenCalledTimes(1);
    expect(timing.mock.calls[0]?.[1]).toMatchObject({ toValue: 64, duration: 195, useNativeDriver: false });
    const easing = timing.mock.calls[0]?.[1].easing;
    expect(easing?.(0.25)).toBeCloseTo(Easing.bezier(0.4, 0, 0.6, 1)(0.25), 5);
    // react-native-web ends an animation at once under test; the story sees the widths between.
    expect(styleOf(root()).width).toBe('64px');
  });

  it('stops the glide when it goes away', async () => {
    motion(false);
    const view = render(sidebar({ open: true }));
    await settle();
    const timing = vi.spyOn(Animated, 'timing');
    view.rerender(sidebar({ open: false }));
    const glide = timing.mock.results[0]?.value as Animated.CompositeAnimation;
    const stop = vi.spyOn(glide, 'stop');
    view.unmount();
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('jumps when the device asks for less motion', async () => {
    const view = render(sidebar({ open: true }));
    await settle();
    const timing = vi.spyOn(Animated, 'timing');
    view.rerender(sidebar({ open: false }));
    expect(styleOf(root()).width).toBe('64px');
    expect(timing).not.toHaveBeenCalled();
  });

  it('jumps to and from a fraction, never gliding from the fraction read as px', async () => {
    motion(false);
    const view = render(sidebar({ open: false, collapsedWidth: 0.5 }));
    await settle();
    expect(styleOf(root()).width).toBe('50%');
    const timing = vi.spyOn(Animated, 'timing');
    view.rerender(sidebar({ open: true, collapsedWidth: 0.5 }));
    expect(styleOf(root()).width).toBe('280px');
    view.rerender(sidebar({ open: false, collapsedWidth: 0.5 }));
    expect(styleOf(root()).width).toBe('50%');
    view.rerender(sidebar({ open: true, collapsedWidth: 0.5 }));
    expect(timing).not.toHaveBeenCalled();
    // Between two px widths it glides again.
    view.rerender(sidebar({ open: false, collapsedWidth: 64 }));
    expect(timing).toHaveBeenCalledTimes(1);
  });

  it('does not glide a variant that does not collapse', async () => {
    motion(false);
    const view = render(sidebar({ variant: 'fixed', width: 280 }));
    await settle();
    const timing = vi.spyOn(Animated, 'timing');
    view.rerender(sidebar({ variant: 'fixed', width: 200 }));
    expect(styleOf(root()).width).toBe('200px');
    expect(timing).not.toHaveBeenCalled();
  });
});

describe('Sidebar (native): 0 wide', () => {
  const sidebar = (open: boolean, collapsedWidth = 0) => (
    <Sidebar variant="collapsible" open={open} collapsedWidth={collapsedWidth}>
      <Pressable role="link">
        <Text>Pedidos</Text>
      </Pressable>
    </Sidebar>
  );
  /** Whether a screen reader finds the link; with no box, Tab has nothing to stop on either. */
  const reached = (): boolean => screen.queryAllByRole('link').length > 0;

  it.each([true, false])('is out of reach, and opening brings it back (less motion: %s)', async (reduced) => {
    motion(reduced);
    const view = render(sidebar(true));
    await settle();
    const link = screen.getByRole('link');
    view.rerender(sidebar(false));
    expect(styleOf(root())).toMatchObject({ width: '0px', display: 'none' });
    expect(reached()).toBe(false);
    view.rerender(sidebar(true));
    expect(styleOf(root())).toMatchObject({ width: '280px', display: 'flex' });
    // The same link: what the content holds was kept.
    expect(screen.getByRole('link')).toBe(link);
  });

  it('is out of reach from the first frame, and stays so when the motion setting is read', async () => {
    motion(false);
    render(sidebar(false));
    expect(reached()).toBe(false);
    await settle();
    expect(reached()).toBe(false);
  });

  it('stays drawn until the glide ends', async () => {
    motion(false);
    const { rerender } = render(sidebar(true));
    await settle();
    const start = vi.fn<Animated.CompositeAnimation['start']>();
    vi.spyOn(Animated, 'timing').mockReturnValue({ start, stop: vi.fn(), reset: vi.fn() });
    const end = (finished: boolean) => act(() => start.mock.lastCall?.[0]?.({ finished }));
    rerender(sidebar(false));
    expect(reached()).toBe(true);
    end(false);
    expect(reached()).toBe(true);
    end(true);
    expect(reached()).toBe(false);
    // Closed again while it was still opening, it glides from where it is.
    rerender(sidebar(true));
    rerender(sidebar(false));
    expect(reached()).toBe(true);
  });

  it('keeps the links of a rail that is only narrow', async () => {
    render(sidebar(false, 56));
    await settle();
    expect(reached()).toBe(true);
  });
});

describe('Sidebar (native): the parts', () => {
  it('pads the header and the footer, and draws the line that parts each from the content', () => {
    render(
      <>
        <SidebarHeader>Loja</SidebarHeader>
        <SidebarFooter>Conta</SidebarFooter>
      </>,
    );
    const divider = asCss(palette.divider);
    expect(styleOf(screen.getByTestId('sidebar-header'))).toMatchObject({
      paddingTop: '16px', paddingLeft: '16px', borderBottomWidth: '1px', borderBottomColor: divider, borderTopWidth: '0px', flexShrink: '0', overflowX: 'hidden',
    });
    expect(styleOf(screen.getByTestId('sidebar-footer'))).toMatchObject({
      paddingTop: '16px', paddingLeft: '16px', borderTopWidth: '1px', borderTopColor: divider, borderBottomWidth: '0px', flexShrink: '0',
    });
  });

  it('scrolls the content, which fills the room left and gives way to the bands', () => {
    render(<SidebarContent>itens</SidebarContent>);
    expect(styleOf(screen.getByTestId('sidebar-content'))).toMatchObject({ overflowY: 'auto', flexGrow: '1', flexShrink: '1' });
  });

  it('lets the first tap reach an item while the keyboard is up, unless told otherwise', () => {
    const { rerender } = render(<SidebarContent>itens</SidebarContent>);
    expect(scrollers.at(-1)?.keyboardShouldPersistTaps).toBe('handled');
    rerender(<SidebarContent keyboardShouldPersistTaps="never">itens</SidebarContent>);
    expect(scrollers.at(-1)?.keyboardShouldPersistTaps).toBe('never');
  });

  it('draws bare text in a Text in every part', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(
      <Sidebar>
        solto
        <SidebarHeader>Loja</SidebarHeader>
        <SidebarContent>itens</SidebarContent>
        <SidebarFooter>Conta</SidebarFooter>
      </Sidebar>,
    );
    for (const text of ['solto', 'Loja', 'itens', 'Conta']) {
      expect(screen.getByText(text).getAttribute('data-testid')).toBeNull();
    }
    expect(errors).not.toHaveBeenCalled();
  });

  it('lets `style` win in every part', () => {
    render(
      <>
        <SidebarHeader style={{ paddingTop: 1 }}>a</SidebarHeader>
        <SidebarContent style={{ flexGrow: 0 }}>b</SidebarContent>
        <SidebarFooter style={{ paddingTop: 3 }}>c</SidebarFooter>
      </>,
    );
    expect(styleOf(screen.getByTestId('sidebar-header')).paddingTop).toBe('1px');
    expect(styleOf(screen.getByTestId('sidebar-content')).flexGrow).toBe('0');
    expect(styleOf(screen.getByTestId('sidebar-footer')).paddingTop).toBe('3px');
  });
});

describe('Sidebar (native): names, refs and touches', () => {
  it('takes a test id, a role, a label and a ref on every piece', async () => {
    const refs = { root: React.createRef<View>(), header: React.createRef<View>(), content: React.createRef<ScrollView>(), footer: React.createRef<View>() };
    render(
      <Sidebar ref={refs.root} dataTestId="menu" role="navigation" aria-label="Menu da loja">
        <SidebarHeader ref={refs.header} dataTestId="menu-topo" aria-label="Topo">a</SidebarHeader>
        <SidebarContent ref={refs.content} dataTestId="menu-itens" aria-label="Itens">b</SidebarContent>
        <SidebarFooter ref={refs.footer} testID="menu-pe" aria-label="Rodape">c</SidebarFooter>
      </Sidebar>,
    );
    await settle();
    expect(screen.getByRole('navigation', { name: 'Menu da loja' })).toBe(screen.getByTestId('menu'));
    expect(refs.root.current).toBe(screen.getByTestId('menu'));
    expect(refs.header.current).toBe(screen.getByTestId('menu-topo'));
    expect(refs.footer.current).toBe(screen.getByTestId('menu-pe'));
    expect(refs.content.current).not.toBeNull();
    expect(screen.getByTestId('menu-topo')).toHaveAttribute('aria-label', 'Topo');
    expect(screen.getByTestId('menu-itens')).toHaveAttribute('aria-label', 'Itens');
    expect(screen.getByTestId('menu-pe')).toHaveAttribute('aria-label', 'Rodape');
  });

  it('hands a press to the item inside, and collapses when the host says so', async () => {
    function Host() {
      const [open, setOpen] = React.useState(true);
      return (
        <Sidebar variant="collapsible" open={open}>
          <SidebarContent>
            <Pressable role="button" onPress={() => setOpen(false)}>
              <Text>Recolher</Text>
            </Pressable>
          </SidebarContent>
        </Sidebar>
      );
    }
    render(<Host />);
    await settle();
    fireEvent.click(screen.getByRole('button', { name: 'Recolher' }));
    expect(styleOf(root()).width).toBe('64px');
  });
});
