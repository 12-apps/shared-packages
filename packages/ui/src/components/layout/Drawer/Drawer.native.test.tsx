import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { Keyboard, Pressable, ScrollView, Text as RNText, TextInput, View, type EmitterSubscription, type KeyboardEvent } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DRAWER_WIDTH } from './Drawer.metrics';
import type { DrawerProps } from './Drawer.types.native';
import { edgePanelLength } from './EdgePanel.native';
import { Drawer, DrawerContent, DrawerHeader } from './index.native';
import { MapPreview } from '../../data-display/MapPreview/index.native';
import { Popover } from '../../data-display/Popover/index.native';
import { Dialog } from '../../feedback/Dialog/index.native';
import { Modal } from '../../feedback/Modal/index.native';
import { ModalStackProvider, StackedModal } from '../../feedback/StackedModal/index.native';
import { UsableModal } from '../../feedback/UsableModal/index.native';
import { PickerSheet } from '../../form/PickerSheet/index.native';
import { DropdownMenu } from '../../navigation/DropdownMenu/index.native';
import { TopLayer } from '../../utility/TopLayer/index.native';
import { pressWithMouse, tap } from '../../../__tests__/press.native';
import { EN_US_MAP_PREVIEW_COPY } from '../../../en-US.data-display';
import { UiProvider } from '../../../provider/UiProvider.native';
import { alpha } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  return { ...actual, ScrollView: vi.fn((props) => React.createElement(actual.ScrollView, props)) };
});

/**
 * Rendered through react-native-web: `Modal` becomes the `[role="dialog"]`
 * overlay, and a resolved style is what the browser would paint. jsdom lays
 * nothing out, so geometry is asserted as the style that decides it.
 */
const PHONE = { top: 24, right: 6, bottom: 34, left: 4 };
const LONG_TITLE =
  'Recusar o pedido de lugar da mesa compartilhada do salão principal porque a conta já foi fechada';

const onPhone = (ui: React.ReactElement): React.ReactElement => (
  <SafeAreaInsetsContext.Provider value={PHONE}>{ui}</SafeAreaInsetsContext.Provider>
);

function renderDrawer(props: Partial<DrawerProps> = {}): { onClose: ReturnType<typeof vi.fn> } {
  const onClose = vi.fn();
  render(
    <Drawer open onClose={onClose} dataTestId="d" {...props}>
      {props.children ?? <DrawerContent>corpo</DrawerContent>}
    </Drawer>,
  );
  return { onClose };
}

const paper = (): HTMLElement => screen.getByTestId('d-paper');

/**
 * Every element inside `root` with something of its own to scroll: one whose
 * column is held to its height (`flexShrink: 1`) never has.
 */
const scrollers = (root: HTMLElement): Element[] =>
  [...root.querySelectorAll('*')].filter(
    (node) =>
      getComputedStyle(node).overflowY === 'auto' &&
      getComputedStyle(node.firstElementChild as Element).flexShrink !== '1',
  );

describe('Drawer (native)', () => {
  it('renders nothing while closed, a modal while open, and unmounts again', async () => {
    const drawer = (open: boolean): React.ReactElement => (
      <Drawer open={open} onClose={vi.fn()} dataTestId="d" aria-label="Filtros">
        <DrawerContent>corpo</DrawerContent>
      </Drawer>
    );
    const { rerender } = render(drawer(false));
    expect(screen.queryAllByRole('dialog')).toHaveLength(0);

    rerender(drawer(true));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(within(paper()).getByText('corpo')).toBeInTheDocument();

    rerender(drawer(false));
    await waitFor(() => expect(screen.queryAllByTestId('d-paper')).toHaveLength(0));
  });

  it('names the paper, not the Modal, which forwards no name to a device', () => {
    renderDrawer({ 'aria-label': 'Filtros' });
    expect(screen.getByRole('group', { name: 'Filtros' })).toBe(paper());
    expect(screen.getByRole('dialog')).not.toHaveAttribute('aria-label');
  });

  it('names the paper by a heading of its own, and leaves an unnamed one without a role', () => {
    renderDrawer({ 'aria-labelledby': 'titulo' });
    expect(paper()).toHaveAttribute('aria-labelledby', 'titulo');
    expect(paper()).toHaveAttribute('role', 'group');
    cleanup();
    renderDrawer();
    expect(paper()).not.toHaveAttribute('role');
  });

  it('closes on a backdrop press, once and with no argument', () => {
    const { onClose } = renderDrawer();
    pressWithMouse(screen.getByTestId('d-backdrop'));
    expect(onClose.mock.calls).toEqual([[]]);
  });

  it('closes on Back, which the web renders as Escape', () => {
    const { onClose } = renderDrawer();
    fireEvent.keyUp(document, { key: 'Escape', code: 'Escape' });
    expect(onClose.mock.calls).toEqual([[]]);
  });

  it('does not close on a press inside the paper', () => {
    const { onClose } = renderDrawer();
    fireEvent.click(screen.getByText('corpo'));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('keeps a see-through backdrop pressable, and draws none when it is hidden', () => {
    const { onClose } = renderDrawer({ backdrop: false });
    const clear = screen.getByTestId('d-backdrop');
    expect(getComputedStyle(clear).backgroundColor).toBe('rgba(0, 0, 0, 0)');
    pressWithMouse(clear);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('draws no backdrop under hideBackdrop', () => {
    renderDrawer({ hideBackdrop: true });
    expect(screen.queryAllByTestId('d-backdrop')).toHaveLength(0);
  });

  it.each([
    [{ anchor: 'left' }, { flexDirection: 'row', justifyContent: 'flex-start' }],
    [{ anchor: 'right' }, { flexDirection: 'row', justifyContent: 'flex-end' }],
    [{ anchor: 'top' }, { justifyContent: 'flex-start' }],
    [{ anchor: 'bottom' }, { justifyContent: 'flex-end' }],
    [{ variant: 'bottom' }, { justifyContent: 'flex-end' }],
    [{ variant: 'glass' }, { flexDirection: 'row', justifyContent: 'flex-end' }],
    [{ variant: 'bottom', anchor: 'right' }, { flexDirection: 'row', justifyContent: 'flex-end' }],
    [{}, { flexDirection: 'row', justifyContent: 'flex-start' }],
  ] as const)('stands %o against its edge', (props, style) => {
    renderDrawer(props);
    expect(screen.getByTestId('d')).toHaveStyle(style);
  });

  it('takes its width on a side and its height on a top or bottom edge', () => {
    renderDrawer({ anchor: 'right', width: 390, height: 200 });
    expect(paper()).toHaveStyle({ width: '390px', height: '100%' });
  });

  it('defaults a side drawer to the web width', () => {
    renderDrawer({ anchor: 'right' });
    expect(paper()).toHaveStyle({ width: `${DRAWER_WIDTH}px`, maxWidth: '100%' });
  });

  it('spans the window at the bottom, hugging its content under height="auto"', () => {
    renderDrawer({ anchor: 'bottom', height: 'auto', width: 120 });
    expect(paper()).toHaveStyle({ width: '100%', maxHeight: '100%' });
    expect(paper().style.height).toBe('');
  });

  it('fills the window at the bottom under height="100dvh"', () => {
    renderDrawer({ anchor: 'bottom', height: '100dvh' });
    expect(paper()).toHaveStyle({ height: '100%' });
  });

  it('draws the bottom sheet a caller shapes with paperStyle', () => {
    renderDrawer({
      anchor: 'bottom',
      height: 'auto',
      paperStyle: { borderTopLeftRadius: 16, borderTopRightRadius: 16, maxWidth: 480, maxHeight: '92dvh' },
    });
    expect(paper()).toHaveStyle({
      borderTopLeftRadius: '16px',
      borderTopRightRadius: '16px',
      maxWidth: '480px',
      maxHeight: '92%',
      alignSelf: 'center',
    });
  });

  it('caps a side drawer without moving it off its edge', () => {
    renderDrawer({ anchor: 'right', paperStyle: { maxWidth: '90vw' } });
    expect(paper()).toHaveStyle({ maxWidth: '90%' });
    expect(getComputedStyle(paper()).alignSelf).not.toBe('center');
  });

  it.each([
    ['bottom', { maxHeight: 600 }, { flexDirection: 'column' }],
    ['top', { maxHeight: 600 }, { flexDirection: 'column' }],
    ['right', { maxWidth: 600 }, { flexDirection: 'row' }],
    ['left', { maxWidth: 600 }, { flexDirection: 'row' }],
  ] as const)('lets a %s paper shrink into the layer under a limit larger than it', (anchor, paperStyle, axis) => {
    renderDrawer({ anchor, paperStyle });
    expect(paper()).toHaveStyle({ flexShrink: '1' });
    expect(getComputedStyle(screen.getByTestId('d')).flexDirection).toBe(axis.flexDirection);
  });

  it('keeps the whole layer as the limit when the one asked for cannot be read', () => {
    renderDrawer({ anchor: 'bottom', paperStyle: { maxHeight: 'calc(1px)' as '1%', maxWidth: '10em' as '1%' } });
    expect(paper()).toHaveStyle({ maxHeight: '100%', maxWidth: '100%' });
  });

  it.each(['light', 'dark'] as const)('hides the page behind a %s glass drawer, which has no blur', (mode) => {
    const theme = createUiTheme({ mode });
    render(
      <UiProvider theme={theme}>
        <Drawer open onClose={vi.fn()} variant="glass" dataTestId="d">
          <DrawerHeader>Filtros</DrawerHeader>
        </Drawer>
      </UiProvider>,
    );
    expect(paper()).toHaveStyle({
      backgroundColor: alpha(theme.palette.background.paper, 0.95),
      borderTopWidth: '1px',
      borderTopColor: alpha(theme.palette.primary.main, 0.2),
    });
  });

  it('reads its paper and its text from the dark theme', () => {
    const dark = createUiTheme({ mode: 'dark' });
    render(
      <UiProvider theme={dark}>
        <Drawer open onClose={vi.fn()} dataTestId="d">
          <DrawerHeader dataTestId="h">Filtros</DrawerHeader>
        </Drawer>
      </UiProvider>,
    );
    expect(paper()).toHaveStyle({ backgroundColor: dark.palette.background.paper });
    expect(screen.getByRole('heading', { name: 'Filtros' })).toHaveStyle({
      color: dark.palette.text.primary,
    });
  });

  it('drops MUI focus-trap switches and DOM attributes instead of forwarding them', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const web = { disableEnforceFocus: true, disableAutoFocus: true, className: 'x', id: 'web-id' };
    renderDrawer(web as Partial<DrawerProps>);
    expect(screen.getByTestId('d')).not.toHaveClass('x');
    expect(document.querySelectorAll('#web-id, .x')).toHaveLength(0);
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it('answers to the web default ids', () => {
    render(
      <Drawer open onClose={vi.fn()}>
        <DrawerHeader onClose={vi.fn()}>Filtros</DrawerHeader>
        <DrawerContent>corpo</DrawerContent>
      </Drawer>,
    );
    for (const id of ['drawer', 'drawer-header', 'drawer-title', 'drawer-close', 'drawer-content']) {
      expect(screen.getByTestId(id)).toBeInTheDocument();
    }
  });
});

describe('Drawer (native) scrolling', () => {
  it('has one scroller around raw children', () => {
    renderDrawer({ children: 'texto corrido' });
    expect(scrollers(paper())).toHaveLength(1);
    expect(within(scrollers(paper())[0] as HTMLElement).getByText('texto corrido')).toBeInTheDocument();
  });

  it('adds none around DrawerContent, which is one, and keeps the header out of it', () => {
    renderDrawer({
      children: [<DrawerHeader key="h">Filtros</DrawerHeader>, <DrawerContent key="c">corpo</DrawerContent>],
    });
    expect(scrollers(paper())).toEqual([screen.getByTestId('drawer-content')]);
    expect(within(screen.getByTestId('drawer-content')).queryAllByText('Filtros')).toHaveLength(0);
  });

  const slots = (
    <>
      <DrawerHeader>Recusar pedido</DrawerHeader>
      <DrawerContent>{LONG_TITLE.repeat(40)}</DrawerContent>
      <RNText>Rodapé</RNText>
    </>
  );
  const Slots = (): React.JSX.Element => slots;

  it('lets the content scroll alone when the slots sit in a fragment, with no key clash', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    renderDrawer({
      children: (
        <>
          <RNText>Aviso</RNText>
          {slots}
        </>
      ),
    });
    expect(scrollers(paper())).toEqual([screen.getByTestId('drawer-content')]);
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it.each([
    ['a plain View', <View key="w">{slots}</View>],
    ['a flex: 1 View', <View key="w" style={{ flex: 1, minHeight: 0 }}>{slots}</View>],
    ['a component of the caller', <Slots key="w" />],
  ])('keeps the foot in the range of the outer scroller behind %s', (_name, children) => {
    renderDrawer({ children });
    const [outer] = scrollers(paper());
    expect(outer).toBe(paper().firstElementChild);
    expect(outer).toContainElement(screen.getByText('Rodapé'));
    // Grows to fill the panel, and never shrinks below what it holds.
    expect(outer?.firstElementChild).toHaveStyle({ flexGrow: '1', flexShrink: '0' });
  });

  it('scrolls everything together beside two DrawerContents, neither of which can own the scroll', () => {
    renderDrawer({ children: [<DrawerContent key="a">um</DrawerContent>, <DrawerContent key="b">dois</DrawerContent>] });
    expect(scrollers(paper())).toContain(paper().firstElementChild);
  });

  describe('when a drawer opens inside it', () => {
    const outerColumn = (): Element | null | undefined => paper().firstElementChild?.firstElementChild;

    it.each([true, false])('keeps its own scroll, the inner one having scroll={%s}', (scroll) => {
      renderDrawer({
        children: [
          <RNText key="t">{LONG_TITLE.repeat(40)}</RNText>,
          <Drawer key="n" open onClose={vi.fn()} scroll={scroll} dataTestId="inner">
            <DrawerContent dataTestId="inner-content">corpo</DrawerContent>
          </Drawer>,
        ],
      });
      expect(screen.getByTestId('inner-content')).toBeInTheDocument();
      expect(outerColumn()).toHaveStyle({ flexShrink: '0' });
    });
  });

  describe('in a room of any height', () => {
    interface Layout {
      y?: number;
      height: number;
    }
    type Handlers = {
      onLayout: (event: { nativeEvent: { layout: Layout } }) => void;
      onContentSizeChange: (width: number, height: number) => void;
    };
    type Host = HTMLElement & { scrollTo: ReturnType<typeof vi.fn> };
    /** The handlers of the newest render: jsdom lays nothing out, so the test says the heights. */
    const handlers = (testID: string | undefined): Handlers =>
      vi
        .mocked(ScrollView as unknown as ReturnType<typeof vi.fn>)
        .mock.calls.filter(([props]) => props.testID === testID)
        .at(-1)?.[0] as Handlers;
    const lay = async (testID: string | undefined, layout: Layout): Promise<void> => {
      await act(async () => handlers(testID).onLayout({ nativeEvent: { layout } }));
    };
    const needs = async (testID: string | undefined, height: number): Promise<void> => {
      await act(async () => handlers(testID).onContentSizeChange(320, height));
    };
    const column = (): HTMLElement => paper().firstElementChild?.firstElementChild as HTMLElement;
    /** Puts `node` at `top` of the window. */
    const stand = (node: Element, top: number, height: number): Host => {
      const at = new DOMRect(0, top, 320, height);
      return Object.assign(node as Host, { getBoundingClientRect: () => at });
    };
    /** A scroller at `top`, scrolled by `offset` through content `length` high; it records where it is told to go. */
    const standScroller = (node: Element, top: number, height: number, length: number, offset = 0): Host => {
      stand(node.firstElementChild as Element, top - offset, length);
      return Object.assign(stand(node, top, height), { scrollTo: vi.fn() });
    };
    const outerScroller = (testID = 'd-paper'): Element => screen.getByTestId(testID).firstElementChild as Element;
    /** The empty views at the foot of the content and of the column. */
    const marks = (): { foot: Element; end: Element } => ({
      foot: screen.getByTestId('drawer-content').nextElementSibling as Element,
      end: column().lastElementChild as Element,
    });
    /** Makes `change`, then lets the frame that mounts it go by; `before` runs between the two. */
    const throughFrame = async (change: () => void, before?: () => void): Promise<void> => {
      const frames: FrameRequestCallback[] = [];
      const held = vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((run) => frames.push(run));
      try {
        await act(async () => change());
        before?.();
        await act(async () => frames.forEach((run) => run(0)));
      } finally {
        held.mockRestore();
      }
    };
    /** react-native-web keeps a view's `onLayout` on its node. */
    const laidOut = async (mark: Element): Promise<void> => {
      await act(async () => {
        (mark as Element & { __reactLayoutHandler: () => void }).__reactLayoutHandler();
      });
    };
    /** The room of the drawer changes, and the frame that mounts it goes by. */
    const roomIs = (height: number, before?: () => void): Promise<void> =>
      throughFrame(() => handlers(undefined).onLayout({ nativeEvent: { layout: { height } } }), before);
    const FIELD = 'Motivo';
    const focus = (field: Host): void => act(() => TextInput.State.focusTextInput(field as never));
    const withField = (
      <>
        <DrawerHeader>Recusar pedido</DrawerHeader>
        <DrawerContent>
          <TextInput aria-label={FIELD} />
        </DrawerContent>
      </>
    );

    it('keeps the content its least room, and the column around it, whatever the drawer is left with', async () => {
      renderDrawer({ children: slots });
      await lay(undefined, { height: 640 });
      await needs('drawer-content', 2000);
      await lay('drawer-content', { y: 64, height: 504 });
      expect(column()).toHaveStyle({ flexShrink: '1', minHeight: '184px' });

      // The keyboard, then a drawer with room again: the same column, so no scroll position moves house.
      const before = column().getAttribute('style');
      await lay('drawer-content', { y: 64, height: 120 });
      await lay(undefined, { height: 150 });
      expect(column()).toHaveAttribute('style', before);
      await lay(undefined, { height: 640 });
      expect(column()).toHaveAttribute('style', before);
    });

    it('asks for no more than short content needs, and follows what stands above it down again', async () => {
      renderDrawer({ children: slots });
      await needs('drawer-content', 40);
      await lay('drawer-content', { y: 564, height: 40 });
      expect(column()).toHaveStyle({ minHeight: '604px' });
      await lay('drawer-content', { y: 84, height: 40 });
      expect(column()).toHaveStyle({ minHeight: '124px' });
    });

    it('adds the foot to the least height, as a device can measure it', async () => {
      renderDrawer({ children: slots });
      await needs('drawer-content', 2000);
      await lay('drawer-content', { y: 64, height: 504 });
      const { foot, end } = marks();
      stand(outerScroller(), 20, 640);
      stand(foot, 568, 0);
      stand(end, 640, 0);
      await laidOut(foot);
      expect(column()).toHaveStyle({ flexShrink: '1', minHeight: '256px' });
      stand(end, 600, 0);
      await laidOut(end);
      expect(column()).toHaveStyle({ minHeight: '216px' });
    });

    it('scrolls everything while the foot cannot be measured, so it stays in reach', async () => {
      renderDrawer({ children: slots });
      await needs('drawer-content', 2000);
      await lay('drawer-content', { y: 64, height: 504 });
      const { foot, end } = marks();
      stand(foot, 568, 0);
      stand(end, 640, 0);
      paper().style.display = 'none';
      await laidOut(end);
      expect(column()).toHaveStyle({ flexShrink: '0' });
      expect(column().style.minHeight).toBe('');
      paper().style.display = '';
      await laidOut(end);
      expect(column()).toHaveStyle({ flexShrink: '1', minHeight: '256px' });
    });

    it('brings the focused field back into view when the keyboard takes the room, once', async () => {
      renderDrawer({ children: withField });
      await lay(undefined, { height: 640 });
      const field = stand(screen.getByLabelText(FIELD), 500, 40);
      const content = standScroller(screen.getByTestId('drawer-content'), 64, 120, 1000, 100);
      const outer = standScroller(outerScroller(), 0, 184, 184);
      focus(field);

      await roomIs(184);
      // 100 already scrolled, 356 to bring its foot to the edge, 8 of air.
      expect(content.scrollTo.mock.calls).toEqual([[{ y: 464, animated: false }]]);
      expect(outer.scrollTo).not.toHaveBeenCalled();

      // Scrolled away from by hand: the keyboard closing hides nothing, so it moves nothing.
      stand(field, 900, 40);
      content.scrollTo.mockClear();
      await roomIs(640);
      expect(content.scrollTo).not.toHaveBeenCalled();
    });

    /** A drawer with room for all of it, and a field that a room of 184 px hides. */
    const focusedDrawer = async (): Promise<{ content: Host }> => {
      renderDrawer({ children: withField });
      await lay(undefined, { height: 640 });
      const field = stand(screen.getByLabelText(FIELD), 500, 40);
      const content = standScroller(screen.getByTestId('drawer-content'), 64, 120, 1000, 100);
      standScroller(outerScroller(), 0, 184, 184);
      focus(field);
      return { content };
    };

    it('scrolls to the same place twice when the keyboard moves on before the first scroll is reported', async () => {
      const { content } = await focusedDrawer();
      await roomIs(190);
      await roomIs(184);
      expect(content.scrollTo.mock.calls).toEqual([[{ y: 464, animated: false }], [{ y: 464, animated: false }]]);
    });

    it('scrolls only once the frame that mounts the new room has gone by', async () => {
      const { content } = await focusedDrawer();
      await roomIs(184, () => expect(content.scrollTo).not.toHaveBeenCalled());
      expect(content.scrollTo).toHaveBeenCalledOnce();
    });

    it('moves nothing for a field that is not displayed, which a device places at zero', async () => {
      const { content } = await focusedDrawer();
      screen.getByLabelText(FIELD).style.display = 'none';
      await roomIs(184);
      expect(content.scrollTo).not.toHaveBeenCalled();
    });

    it('moves the drawer by what the content could not bring into view', async () => {
      renderDrawer({ children: withField });
      await lay(undefined, { height: 640 });
      const field = stand(screen.getByLabelText(FIELD), 500, 40);
      const content = standScroller(screen.getByTestId('drawer-content'), 164, 120, 1000);
      const outer = standScroller(outerScroller(), 0, 150, 300);
      focus(field);
      await roomIs(150);
      // Up 264 in the content, to 236; its foot is then 126 under the drawer's edge, and 8 of air.
      expect(content.scrollTo.mock.calls).toEqual([[{ y: 264, animated: false }]]);
      expect(outer.scrollTo.mock.calls).toEqual([[{ y: 134, animated: false }]]);
    });

    it('leaves a place scrolled to by hand alone when no field has the focus', async () => {
      renderDrawer({ children: withField });
      await lay(undefined, { height: 640 });
      const field = stand(screen.getByLabelText(FIELD), 500, 40);
      const content = standScroller(screen.getByTestId('drawer-content'), 64, 120, 1000);
      standScroller(outerScroller(), 0, 184, 184);
      focus(field);
      act(() => TextInput.State.blurTextInput(field as never));
      await roomIs(184);
      expect(content.scrollTo).not.toHaveBeenCalled();
    });

    it('moves only the drawer for a field in the foot, and leaves the content where it was read', async () => {
      renderDrawer({
        children: [
          <DrawerContent key="c">{LONG_TITLE.repeat(40)}</DrawerContent>,
          <TextInput key="f" aria-label={FIELD} />,
        ],
      });
      await lay(undefined, { height: 640 });
      // As it stands in a 150 px room: 100 of header, 120 of content, 80 of foot.
      const field = stand(screen.getByLabelText(FIELD), 220, 80);
      const content = standScroller(screen.getByTestId('drawer-content'), 100, 120, 2000);
      const outer = standScroller(outerScroller(), 0, 150, 300);
      focus(field);
      await roomIs(150);
      expect(content.scrollTo).not.toHaveBeenCalled();
      expect(outer.scrollTo.mock.calls).toEqual([[{ y: 150, animated: false }]]);
    });

    it('stays where it is for a field in a drawer opened over it', async () => {
      const drawers = (inner: boolean): React.ReactElement => (
        <Drawer open onClose={vi.fn()} dataTestId="d">
          <DrawerContent>
            <RNText>{LONG_TITLE.repeat(40)}</RNText>
            <Drawer open={inner} onClose={vi.fn()} dataTestId="inner">
              <DrawerContent dataTestId="inner-content">
                <TextInput aria-label={FIELD} />
              </DrawerContent>
            </Drawer>
          </DrawerContent>
        </Drawer>
      );
      // Opened after, as a tap does: the one mounted last holds the focus.
      const { rerender } = render(drawers(false));
      rerender(drawers(true));
      const field = stand(screen.getByLabelText(FIELD), 500, 40);
      const content = standScroller(screen.getByTestId('drawer-content'), 0, 120, 2000);
      const innerContent = standScroller(screen.getByTestId('inner-content'), 0, 120, 1000);
      for (const id of ['d-paper', 'inner-paper']) standScroller(outerScroller(id), 0, 120, 120);
      focus(field);
      // Both drawers' scrollers are untagged: each hears of the keyboard.
      const rooms = vi
        .mocked(ScrollView as unknown as ReturnType<typeof vi.fn>)
        .mock.calls.filter(([props]) => props.testID === undefined)
        .map(([props]) => props as Handlers);
      for (const height of [640, 120]) {
        await throughFrame(() => rooms.forEach(({ onLayout }) => onLayout({ nativeEvent: { layout: { height } } })));
      }
      expect(innerContent.scrollTo).toHaveBeenCalled();
      expect(content.scrollTo).not.toHaveBeenCalled();
    });

    it.each<[string, (open: boolean, field: React.ReactElement) => React.ReactElement]>([
      ['Dialog', (open, field) => <Dialog open={open} onClose={vi.fn()}>{field}</Dialog>],
      ['Modal', (open, field) => <Modal open={open} onClose={vi.fn()}>{field}</Modal>],
      ['TopLayer', (open, field) => <TopLayer open={open} onClose={vi.fn()} label="Camada">{field}</TopLayer>],
      [
        'StackedModal',
        (open, field) => (
          <StackedModal open={open} onClose={vi.fn()} navigationTitle="Painel" backLabel="Voltar" closeLabel="Fechar" modalId="m">
            {field}
          </StackedModal>
        ),
      ],
      [
        'UsableModal',
        (open, field) => (
          <UsableModal open={open} onClose={vi.fn()} title="Modal" backLabel="Voltar" closeLabel="Fechar">
            {field}
          </UsableModal>
        ),
      ],
      [
        'DropdownMenu',
        (open, field) => <DropdownMenu open={open} items={[{ id: 'f', label: '', component: field }]} trigger="Menu" />,
      ],
      ['Popover', (open, field) => <Popover open={open} onClose={vi.fn()}>{field}</Popover>],
      [
        'PickerSheet',
        // It takes no children: its own search is the field.
        (open) => (
          <PickerSheet
            open={open}
            onClose={vi.fn()}
            title="Categoria"
            searchPlaceholder="Buscar"
            searchLabel={FIELD}
            closeLabel="Fechar"
            items={[]}
            onPick={vi.fn()}
            animated={false}
          />
        ),
      ],
    ])('stays where it is for a field in a %s opened over it', async (_name, overlay) => {
      const drawer = (open: boolean): React.ReactElement => (
        <ModalStackProvider>
          <Drawer open onClose={vi.fn()} dataTestId="d">
            <DrawerContent>{overlay(open, <TextInput aria-label={FIELD} />)}</DrawerContent>
          </Drawer>
        </ModalStackProvider>
      );
      const { rerender } = render(drawer(false));
      await lay(undefined, { height: 640 });
      const room = handlers(undefined);
      rerender(drawer(true));
      const field = stand(await screen.findByLabelText(FIELD), 500, 40);
      const content = standScroller(screen.getByTestId('drawer-content'), 0, 120, 2000);
      standScroller(outerScroller(), 0, 120, 120);
      // An overlay takes the focus to itself as it opens; only then does the field keep it.
      await waitFor(() => {
        focus(field);
        expect(document.activeElement).toBe(field);
      });
      await throughFrame(() => room.onLayout({ nativeEvent: { layout: { height: 120 } } }));
      expect(content.scrollTo).not.toHaveBeenCalled();
    });

    it('stays where it is for the search of a map made fullscreen over it', async () => {
      renderDrawer({
        children: (
          <DrawerContent>
            <MapPreview copy={EN_US_MAP_PREVIEW_COPY} showSearch animated={false} />
          </DrawerContent>
        ),
      });
      await lay(undefined, { height: 640 });
      fireEvent.click(screen.getByTestId('fullscreen-button'));
      const field = stand(within(screen.getByTestId('map-fullscreen')).getByRole('textbox'), 500, 40);
      const content = standScroller(screen.getByTestId('drawer-content'), 0, 120, 2000);
      standScroller(outerScroller(), 0, 120, 120);
      // The map focuses its button as it opens; only then does the field keep the focus.
      await waitFor(() => {
        focus(field);
        expect(document.activeElement).toBe(field);
      });
      await roomIs(120);
      expect(content.scrollTo).not.toHaveBeenCalled();
    });

    it('keeps the content mounted when a second one joins it', () => {
      const drawer = (two: boolean): React.ReactElement => (
        <Drawer open onClose={vi.fn()} dataTestId="d">
          <DrawerContent key="a">
            <TextInput aria-label={FIELD} />
          </DrawerContent>
          {two ? <DrawerContent key="b">dois</DrawerContent> : null}
        </Drawer>
      );
      const { rerender } = render(drawer(false));
      const field = screen.getByLabelText(FIELD);
      rerender(drawer(true));
      expect(screen.getByLabelText(FIELD)).toBe(field);
    });
  });

  it('hands the scroll over and back as DrawerContent comes and goes, remounting nothing', () => {
    const drawer = (ready: boolean): React.ReactElement => (
      <Drawer open onClose={vi.fn()} dataTestId="d">
        <input aria-label="Motivo" />
        {ready ? <DrawerContent>corpo</DrawerContent> : null}
      </Drawer>
    );
    const { rerender } = render(drawer(false));
    const field = screen.getByLabelText('Motivo');
    expect(scrollers(paper())).toHaveLength(1);
    rerender(drawer(true));
    expect(scrollers(paper())).toEqual([screen.getByTestId('drawer-content')]);
    rerender(drawer(false));
    expect(scrollers(paper())).toHaveLength(1);
    expect(scrollers(paper())[0]).toContainElement(field);
  });

  it('lets a tap through to a button while the keyboard is up, in both scrollers', () => {
    vi.mocked(ScrollView as unknown as ReturnType<typeof vi.fn>).mockClear();
    renderDrawer();
    const taps = vi
      .mocked(ScrollView as unknown as ReturnType<typeof vi.fn>)
      .mock.calls.map(([props]) => [props.testID, props.keyboardShouldPersistTaps]);
    expect(new Map(taps as [string | undefined, string][])).toEqual(
      new Map([
        [undefined, 'handled'],
        ['drawer-content', 'handled'],
      ]),
    );
  });

  it('leaves scrolling to a child that owns it under scroll={false}', () => {
    renderDrawer({ scroll: false, children: <RNText>lista</RNText> });
    expect(scrollers(paper())).toHaveLength(0);
    expect(within(paper()).getByText('lista')).toBeInTheDocument();
  });
});

describe('Drawer (native) safe area', () => {
  it.each([
    ['left', { paddingTop: '24px', paddingBottom: '34px', paddingLeft: '4px', paddingRight: '0px' }],
    ['right', { paddingTop: '24px', paddingBottom: '34px', paddingLeft: '0px', paddingRight: '6px' }],
    ['top', { paddingTop: '24px', paddingBottom: '0px', paddingLeft: '4px', paddingRight: '6px' }],
    ['bottom', { paddingTop: '0px', paddingBottom: '34px', paddingLeft: '4px', paddingRight: '6px' }],
  ] as const)('pads the edges a %s paper touches', (anchor, padding) => {
    render(
      onPhone(
        <Drawer open onClose={vi.fn()} anchor={anchor} dataTestId="d">
          <DrawerContent>corpo</DrawerContent>
        </Drawer>,
      ),
    );
    expect(paper()).toHaveStyle(padding);
  });

  it('stops a bottom paper under the status bar', () => {
    render(
      onPhone(
        <Drawer open onClose={vi.fn()} anchor="bottom" height="100dvh" dataTestId="d">
          <DrawerContent>corpo</DrawerContent>
        </Drawer>,
      ),
    );
    expect(screen.getByTestId('d')).toHaveStyle({ paddingTop: '24px' });
  });

  it('pads nothing with no provider above', () => {
    renderDrawer({ anchor: 'bottom' });
    expect(paper()).toHaveStyle({ paddingBottom: '0px' });
  });
});

describe('Drawer (native) under the soft keyboard', () => {
  const WINDOW = 640;
  const KEYBOARD = 300;

  afterEach(() => {
    vi.mocked(Keyboard.addListener).mockRestore();
    vi.unstubAllGlobals();
  });

  it('lifts a bottom paper by the keyboard, whose own height replaces the bottom inset', async () => {
    const listeners = new Map<string, (event: KeyboardEvent) => void>();
    vi.spyOn(Keyboard, 'addListener').mockImplementation((name, listener) => {
      listeners.set(name, listener);
      return { remove: () => listeners.delete(name) } as unknown as EmitterSubscription;
    });
    /** react-native-web builds one observer for every `onLayout`, on first use. */
    const observed = vi.fn((_notify: ResizeObserverCallback) => ({
      observe: vi.fn(),
      unobserve: vi.fn(),
      disconnect: vi.fn(),
    }));
    vi.stubGlobal('ResizeObserver', observed);
    render(
      onPhone(
        <Drawer open onClose={vi.fn()} anchor="bottom" height="auto" dataTestId="d">
          <DrawerContent>
            <input aria-label="Motivo" />
          </DrawerContent>
        </Drawer>,
      ),
    );
    const layer = screen.getByTestId('d');
    Object.defineProperty(layer, 'offsetHeight', { configurable: true, value: WINDOW });
    act(() => {
      const [notify] = observed.mock.calls[0]!;
      notify([{ target: layer } as unknown as ResizeObserverEntry], {} as ResizeObserver);
    });
    const endCoordinates = { screenX: 0, screenY: WINDOW - KEYBOARD, width: 360, height: KEYBOARD };
    act(() => {
      listeners.get('keyboardDidShow')?.({ endCoordinates } as KeyboardEvent);
    });

    await waitFor(() => expect(layer).toHaveStyle({ paddingBottom: `${KEYBOARD}px` }));
    expect(paper()).toHaveStyle({ paddingBottom: '0px' });
    expect(layer).toHaveStyle({ paddingTop: '24px' });

    act(() => {
      listeners.get('keyboardDidHide')?.({ endCoordinates } as KeyboardEvent);
    });
    await waitFor(() => expect(paper()).toHaveStyle({ paddingBottom: '34px' }));
  });
});

describe('Drawer slots (native) outside a Drawer', () => {
  it('draws a header whose close button says what it closes', () => {
    const onClose = vi.fn();
    render(
      <DrawerHeader onClose={onClose} closeLabel="Fechar painel" dataTestId="painel">
        Comanda
      </DrawerHeader>,
    );
    expect(screen.getByRole('heading', { name: 'Comanda', level: 6 })).toBeInTheDocument();
    const close = screen.getByRole('button', { name: 'Fechar painel' });
    expect(close).toHaveStyle({ marginRight: '-12px' });
    expect(close).toBe(screen.getByTestId('painel-close'));
    fireEvent.click(close);
    expect(onClose.mock.calls).toEqual([[]]);
  });

  it('names the close button in English by default', () => {
    render(<DrawerHeader onClose={vi.fn()}>Comanda</DrawerHeader>);
    expect(screen.getByRole('button', { name: 'Close drawer' })).toBeInTheDocument();
  });

  it('draws no close button without an onClose, or when told not to', () => {
    render(
      <>
        <DrawerHeader>Um</DrawerHeader>
        <DrawerHeader onClose={vi.fn()} showCloseButton={false}>
          Dois
        </DrawerHeader>
      </>,
    );
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('lets a long title wrap beside the close button', () => {
    render(
      <DrawerHeader onClose={vi.fn()} dataTestId="h">
        {LONG_TITLE}
      </DrawerHeader>,
    );
    expect(screen.getByTestId('h-title')).toHaveStyle({ minWidth: '0px', flexShrink: '1' });
    expect(getComputedStyle(screen.getByText(LONG_TITLE)).whiteSpace).toBe('pre-wrap');
  });

  it('pads the content inside its scroller, unless padding is off', () => {
    render(
      <>
        <DrawerContent dataTestId="com">um</DrawerContent>
        <DrawerContent dataTestId="sem" padding={false}>
          dois
        </DrawerContent>
      </>,
    );
    expect(screen.getByTestId('com').firstElementChild).toHaveStyle({ paddingTop: '16px' });
    expect(screen.getByTestId('sem').firstElementChild).toHaveStyle({ paddingTop: '0px' });
  });
});

describe('edgePanelLength', () => {
  it.each([
    [390, 390],
    [0, 0],
    [0.5, '50%'],
    [1, '100%'],
    ['100dvh', '100%'],
    ['92vh', '92%'],
    ['50%', '50%'],
    ['auto', undefined],
    [undefined, undefined],
  ] as const)('reads %s as %s', (value, expected) => {
    expect(edgePanelLength(value)).toBe(expected);
  });
});

describe('Drawer (native) kept mounted inside a Pressable', () => {
  it.each([
    ['the mouse', pressWithMouse],
    ['a touch', tap],
  ])('closes from a press outside by %s, and the parent is not pressed', async (_, press) => {
    const card = vi.fn();
    const closed = vi.fn();
    function Card(): React.JSX.Element {
      const [open, setOpen] = React.useState(true);
      return (
        <Pressable onPress={card} testID="card">
          <Drawer
            open={open}
            onClose={() => {
              closed();
              setOpen(false);
            }}
            dataTestId="d"
          >
            <RNText>Aviso</RNText>
          </Drawer>
        </Pressable>
      );
    }
    render(<Card />);
    press(screen.getByTestId('d-backdrop'));
    expect(closed).toHaveBeenCalledTimes(1);
    expect(card).not.toHaveBeenCalled();
    pressWithMouse(screen.getByTestId('card'));
    expect(card).toHaveBeenCalledTimes(1);
  });
});
