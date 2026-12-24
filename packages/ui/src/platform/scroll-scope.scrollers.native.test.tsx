import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import * as ReactNative from 'react-native';
import { Keyboard, ScrollView, Text, TextInput, View } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FormScopeProvider, useFormScope } from './form-scope.native';
import { FieldScrollView, ScrollScope, useRevealField, useScrollersAround } from './scroll-scope.native';
import { AlertDialog } from '../components/data-display/AlertDialog/index.native';
import { Popover } from '../components/data-display/Popover/index.native';
import { Dialog, DialogContent } from '../components/feedback/Dialog/index.native';
import { Modal } from '../components/feedback/Modal/index.native';
import { StackedModal } from '../components/feedback/StackedModal/index.native';
import { UsableModal } from '../components/feedback/UsableModal/index.native';
import { ToastHost } from '../components/feedback/toast-host/ToastHost.native';
import { AppFrame } from '../components/layout/AppFrame/index.native';
import { Box } from '../components/layout/Box/index.native';
import { Drawer, DrawerContent } from '../components/layout/Drawer/index.native';
import { Panel } from '../components/layout/Panel/index.native';
import { Screen } from '../components/layout/Screen/index.native';
import { ScrollArea } from '../components/layout/ScrollArea/index.native';
import { SettingsPane } from '../components/layout/SettingsLayout/SettingsPane.native';
import { Sidebar, SidebarContent } from '../components/layout/Sidebar/index.native';
import { TableFilter } from '../components/layout/TableFilter/index.native';
import { AppHeader } from '../components/navigation/AppHeader/index.native';
import { DropdownMenu } from '../components/navigation/DropdownMenu/index.native';
import { FixedLayer } from '../components/utility/FixedLayer/index.native';
import { Portal, PortalHost } from '../components/utility/Portal/index.native';
import { TopLayer } from '../components/utility/TopLayer/index.native';
import { PT_BR_TABLE_FILTER_COPY } from '../pt-BR';

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  return { ...actual, ScrollView: vi.fn((props) => React.createElement(actual.ScrollView, props)) };
});

/**
 * WHICH SCROLLERS A FORM CAN MOVE, AND WHERE A FORM ENDS.
 *
 * jsdom lays nothing out, so each test stands the scrollers in the window
 * itself: 300 tall, over content 1000 tall, with the field 600 down.
 */
const scrollView = vi.mocked(ScrollView as unknown as ReturnType<typeof vi.fn>);

const place = (node: Element, top: () => number, height: number): void => {
  Object.assign(node, { getBoundingClientRect: () => new DOMRect(0, top(), 320, height) });
};

/** The scrollers a node is in, from the innermost out. */
function scrollersOf(node: Element): Element[] {
  const found: Element[] = [];
  for (let at = node.parentElement; at; at = at.parentElement) if ('getInnerViewRef' in at) found.push(at);
  return found;
}

/** Stands the scroller nearest `field`, and answers how far it was sent. */
function stand(field: Element, scroller: Element): { sentTo: number | null } {
  const moved: { sentTo: number | null } = { sentTo: null };
  place(scroller, () => 0, 300);
  place(scroller.firstElementChild as Element, () => -(moved.sentTo ?? 0), 1000);
  place(field, () => 600 - (moved.sentTo ?? 0), 40);
  Object.assign(scroller, { scrollTo: ({ y }: { y: number }) => { moved.sentTo = y; } });
  return moved;
}

/** Says what is around it, and asks to be brought into view when it is pressed. */
function Probe(): React.JSX.Element {
  const ref = React.useRef<View>(null);
  const reveal = useRevealField();
  const around = useScrollersAround().length;
  const form = useFormScope() === null ? 'fora' : 'dentro';
  return (
    <View ref={ref} testID="probe" {...{ onClick: () => reveal(ref.current as View) }}>
      <Text testID="around">{`${around} ${form}`}</Text>
    </View>
  );
}

const nothing = (): void => undefined;
const anchor = { getBoundingClientRect: () => new DOMRect(60, 200, 40, 40), measureInWindow: (say: (...box: number[]) => void) => say(60, 200, 40, 40) };
const modalCopy = { title: 'Editar', closeLabel: 'Fechar', backLabel: 'Voltar' };

const filter = (main: React.ReactNode, panel: React.ReactNode): React.JSX.Element => (
  <TableFilter open onOpenChange={nothing} copy={PT_BR_TABLE_FILTER_COPY}>
    <TableFilter.Layout>
      <TableFilter.Main>{main}</TableFilter.Main>
      <TableFilter.Panel onClearAll={nothing}>{panel}</TableFilter.Panel>
    </TableFilter.Layout>
  </TableFilter>
);

/** Each piece that scrolls what a caller gives it, and how many scrollers stand around that. */
const SCROLLERS: Record<string, [React.ReactElement, number]> = {
  Screen: [<Screen key="s"><Probe /></Screen>, 1],
  'AppFrame.Main': [<AppFrame key="a"><AppFrame.Main><Probe /></AppFrame.Main></AppFrame>, 1],
  'Box scroll': [<Box key="b" scroll><Probe /></Box>, 1],
  'Box scroll="end"': [<Box key="e" scroll="end"><Probe /></Box>, 1],
  ScrollArea: [<ScrollArea key="sa" regionLabel="Lista"><Probe /></ScrollArea>, 1],
  Panel: [<Panel key="p" title="Novo"><Probe /></Panel>, 1],
  'SettingsPane fill': [<SettingsPane key="sp" fill wide style={{ frame: {}, inset: {} }}><Probe /></SettingsPane>, 1],
  SidebarContent: [<Sidebar key="si"><SidebarContent><Probe /></SidebarContent></Sidebar>, 1],
  'TableFilter.Main': [filter(<Probe />, null), 1],
  'TableFilter.Panel': [filter(null, <Probe />), 1],
  Dialog: [<Dialog key="d" open><Probe /></Dialog>, 1],
  DialogContent: [<Dialog key="dc" open><DialogContent><Probe /></DialogContent></Dialog>, 1],
  Modal: [<Modal key="m" open><Probe /></Modal>, 1],
  StackedModal: [<StackedModal key="st" open onClose={nothing} navigationTitle="Editar" backLabel="Voltar" closeLabel="Fechar"><Probe /></StackedModal>, 1],
  UsableModal: [<UsableModal key="u" open onClose={nothing} {...modalCopy}><Probe /></UsableModal>, 1],
  Popover: [<Popover key="po" open anchorEl={anchor as never}><Probe /></Popover>, 1],
  Drawer: [<Drawer key="dr" open onClose={nothing}><Probe /></Drawer>, 1],
  DrawerContent: [<Drawer key="drc" open onClose={nothing}><DrawerContent><Probe /></DrawerContent></Drawer>, 2],
  'DrawerContent behind a wrapper': [<Drawer key="drw" open onClose={nothing}><View><DrawerContent><Probe /></DrawerContent></View></Drawer>, 2],
  AlertDialog: [<AlertDialog key="al" open title="Excluir?"><Probe /></AlertDialog>, 2],
};

beforeEach(() => {
  scrollView.mockClear();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('a scroller of the library', () => {
  it.each(Object.entries(SCROLLERS))('%s brings a view into view', async (_name, [ui, count]) => {
    render(ui);
    const probe = await screen.findByTestId('probe');
    expect(screen.getByTestId('around')).toHaveTextContent(new RegExp(`^${count} `));
    const scrollers = scrollersOf(probe);
    expect(scrollers).toHaveLength(count);
    // One at a time: a scroller that is not stood measures nothing, so it is stood flush with its content.
    for (const target of scrollers) {
      for (const other of scrollers) {
        place(other, () => 0, 1000);
        place(other.firstElementChild as Element, () => 0, 1000);
      }
      const moved = stand(probe, target);
      fireEvent.click(probe);
      await waitFor(() => expect(moved.sentTo).toBe(348));
    }
  });

  // A plain `Box scroll` leaves its taps to React Native, by its own rule.
  it.each(Object.entries(SCROLLERS).filter(([name]) => name !== 'Box scroll'))('%s gives the first tap to what it holds while the keyboard is up', async (_name, [ui]) => {
    render(ui);
    await screen.findByTestId('probe');
    const down = scrollView.mock.calls.map(([props]) => props as { horizontal?: boolean; keyboardShouldPersistTaps?: string }).filter(({ horizontal }) => !horizontal);
    expect(down.length).toBeGreaterThan(0);
    expect(down.map((props) => props.keyboardShouldPersistTaps)).toEqual(down.map(() => 'handled'));
  });

  it.each(Object.entries(SCROLLERS))('%s puts no scope between its scroll view and what that holds', async (_name, [ui]) => {
    render(ui);
    await screen.findByTestId('probe');
    const held = scrollView.mock.calls.flatMap(([props]) => React.Children.toArray((props as React.PropsWithChildren).children));
    expect(held.length).toBeGreaterThan(0);
    // A scope round another `ScrollView` is where it belongs: `AlertDialog` has one scroller in the other.
    const between = held.filter((child) => React.isValidElement(child) && child.type === ScrollScope && (child.props as { children: React.ReactElement }).children.type !== ScrollView);
    expect(between).toHaveLength(0);
  });

  it('is no scroller of a sideways area', () => {
    render(<ScrollArea regionLabel="Fotos" orientation="horizontal"><Probe /></ScrollArea>);
    expect(screen.getByTestId('around')).toHaveTextContent('0 fora');
  });

  it('shows a view above the keyboard, not behind it', async () => {
    Object.assign(Keyboard, { metrics: () => ({ screenY: 200 }) });
    try {
      render(<Screen><Probe /></Screen>);
      const probe = screen.getByTestId('probe');
      const moved = stand(probe, scrollersOf(probe)[0] as Element);
      fireEvent.click(probe);
      await waitFor(() => expect(moved.sentTo).toBe(448));
    } finally {
      Object.assign(Keyboard, { metrics: undefined });
    }
  });
});

describe('a scroller that takes the props of a ScrollView', () => {
  const rows = [<Text key="bar" testID="bar">Filtros</Text>, <Text key="list" testID="list">Pedidos</Text>];
  const pinned = (id: string): boolean => {
    for (let at: Element | null = screen.getByTestId(id); at; at = at.parentElement) if (getComputedStyle(at).position === 'sticky') return true;
    return false;
  };

  it.each<[string, (sticky: number[]) => React.ReactElement]>([
    ['FieldScrollView', (sticky) => <FieldScrollView stickyHeaderIndices={sticky}>{rows}</FieldScrollView>],
    ['SidebarContent', (sticky) => <Sidebar><SidebarContent stickyHeaderIndices={sticky}>{rows}</SidebarContent></Sidebar>],
  ])('%s pins the child stickyHeaderIndices names, and no other', (_name, draw) => {
    const { rerender } = render(draw([0]));
    expect([pinned('bar'), pinned('list')]).toEqual([true, false]);
    rerender(draw([1]));
    expect([pinned('bar'), pinned('list')]).toEqual([false, true]);
  });

  it('Screen holds its children as one, so stickyHeaderIndices pins them together', () => {
    render(<Screen scrollViewProps={{ stickyHeaderIndices: [0] }}>{rows}</Screen>);
    expect([pinned('bar'), pinned('list')]).toEqual([true, true]);
  });
});

describe('FieldScrollView', () => {
  type Drawn = { onLayout: (event: { nativeEvent: { layout: { height: number } } }) => void };
  const laidOut = async (height: number): Promise<void> => {
    await act(async () => (scrollView.mock.lastCall?.[0] as Drawn).onLayout({ nativeEvent: { layout: { height } } }));
  };

  it('keeps the focused field in view when the keyboard takes part of its room', async () => {
    render(<FieldScrollView><TextInput testID="field" /></FieldScrollView>);
    await laidOut(640);
    const field = screen.getByTestId('field');
    act(() => TextInput.State.focusTextInput(field as never));
    const moved = stand(field, scrollersOf(field)[0] as Element);
    await laidOut(300);
    await waitFor(() => expect(moved.sentTo).toBe(348));
  });

  it('counts a keyboard once in an overlay that already gave it its room', async () => {
    // The keyboard was up as the overlay opened, so the scroller already ends where the keyboard starts.
    Object.assign(Keyboard, { metrics: () => ({ screenY: 300 }) });
    try {
      render(<FieldScrollView><TextInput testID="field" autoFocus /><Probe /></FieldScrollView>);
      await laidOut(640);
      const field = screen.getByTestId('field');
      act(() => TextInput.State.focusTextInput(field as never));
      const moved = stand(field, scrollersOf(field)[0] as Element);
      await laidOut(300);
      await waitFor(() => expect(moved.sentTo).toBe(348));
      // Asked again, by the form this time: the field is in view, so the same place is kept.
      const again = vi.fn();
      Object.assign(scrollersOf(field)[0] as Element, { scrollTo: again });
      const probe = screen.getByTestId('probe');
      place(probe, () => field.getBoundingClientRect().top, 40);
      const asked = vi.fn((say: (...box: number[]) => void) => say(0, field.getBoundingClientRect().top, 320, 40));
      Object.assign(probe, { measureInWindow: asked });
      fireEvent.click(probe);
      await waitFor(() => expect(asked).toHaveBeenCalled());
      await act(async () => undefined);
      expect(again).not.toHaveBeenCalled();
    } finally {
      Object.assign(Keyboard, { metrics: undefined });
    }
  });

  it('moves the scroller around it too, when the one inside loses room and the focused field would stay out of view', async () => {
    render(<FieldScrollView testID="outer"><FieldScrollView testID="inner"><TextInput testID="field" /></FieldScrollView></FieldScrollView>);
    // The inner one is drawn last, so it is the one `laidOut` lays out.
    await laidOut(500);
    const outer = screen.getByTestId('outer');
    const inner = screen.getByTestId('inner');
    const field = screen.getByTestId('field');
    act(() => TextInput.State.focusTextInput(field as never));
    // The outer one shows 0 to 300. The inner one starts 500 down it, and the field 500 down the inner one.
    const sent = { outer: 0, inner: 0 };
    const innerTop = (): number => 500 - sent.outer;
    const fieldTop = (): number => innerTop() + 500 - sent.inner;
    place(outer, () => 0, 300);
    place(outer.firstElementChild as Element, () => -sent.outer, 1000);
    place(inner, innerTop, 200);
    place(inner.firstElementChild as Element, () => innerTop() - sent.inner, 900);
    place(field, fieldTop, 40);
    Object.assign(outer, { scrollTo: ({ y }: { y: number }) => { sent.outer = y; } });
    Object.assign(inner, { scrollTo: ({ y }: { y: number }) => { sent.inner = y; } });
    await laidOut(200);
    await waitFor(() => expect(sent).toEqual({ outer: 400, inner: 348 }));
    expect(fieldTop()).toBe(252);
  });

  /** The library's scrollers a `FieldScrollView` can stand in. */
  const HOSTS: Record<string, (inside: React.ReactNode) => React.ReactElement> = {
    FieldScrollView: (inside) => <FieldScrollView>{inside}</FieldScrollView>,
    Dialog: (inside) => <Dialog open>{inside}</Dialog>,
    AlertDialog: (inside) => <AlertDialog open title="Excluir?">{inside}</AlertDialog>,
    Drawer: (inside) => <Drawer open onClose={nothing}>{inside}</Drawer>,
  };
  type Laid = Partial<Drawn> & { testID?: string };
  const layoutOf = (isInner: boolean): Drawn['onLayout'] =>
    scrollView.mock.calls.map(([props]) => props as Laid).filter((props) => props.onLayout && (props.testID === 'inner') === isInner).at(-1)?.onLayout as Drawn['onLayout'];
  /** One frame lays both out; what each answers waits for the next, so both have answered at the end. */
  const bothLaidOut = async (outer: number, inner: number): Promise<void> => {
    const frames: FrameRequestCallback[] = [];
    const held = vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((run) => frames.push(run));
    await act(async () => {
      layoutOf(true)({ nativeEvent: { layout: { height: inner } } });
      layoutOf(false)({ nativeEvent: { layout: { height: outer } } });
    });
    await act(async () => frames.forEach((run) => run(0)));
    held.mockRestore();
  };

  it.each(Object.entries(HOSTS))('keeps the focused field in view when it loses room together with the %s around it', async (_name, host) => {
    render(host(<FieldScrollView testID="inner"><TextInput testID="field" /></FieldScrollView>));
    await bothLaidOut(640, 500);
    const field = screen.getByTestId('field');
    await waitFor(() => {
      act(() => TextInput.State.focusTextInput(field as never));
      expect(field).toHaveFocus();
    });
    const [inner, ...around] = scrollersOf(field) as [Element, ...Element[]];
    const outer = around.pop() as Element;
    // The outer one shows 0 to 300 by now, the inner one 100 to 260, and the field stands at 500.
    const sent = { outer: 0, inner: 0 };
    const innerTop = (): number => 100 - sent.outer;
    const fieldTop = (): number => innerTop() + 400 - sent.inner;
    place(outer, () => 0, 300);
    place(outer.firstElementChild as Element, () => -sent.outer, 1000);
    // `AlertDialog` has a second scroller of its own: all of what it holds shows.
    for (const between of around) for (const node of [between, between.firstElementChild as Element]) place(node, () => -sent.outer, 1000);
    place(inner, innerTop, 160);
    place(inner.firstElementChild as Element, () => innerTop() - sent.inner, 900);
    place(field, fieldTop, 40);
    Object.assign(outer, { scrollTo: ({ y }: { y: number }) => { sent.outer = y; } });
    Object.assign(inner, { scrollTo: ({ y }: { y: number }) => { sent.inner = y; } });
    await bothLaidOut(300, 160);
    expect(sent).toEqual({ outer: 0, inner: 288 });
    expect(fieldTop()).toBe(212);
  });

  it('leaves the page where it is for a field in a layer that stands over it', async () => {
    render(<FieldScrollView><FixedLayer><FieldScrollView testID="inner"><TextInput testID="field" /></FieldScrollView></FixedLayer></FieldScrollView>);
    act(() => layoutOf(true)({ nativeEvent: { layout: { height: 640 } } }));
    const field = screen.getByTestId('field');
    act(() => TextInput.State.focusTextInput(field as never));
    const page = scrollView.mock.calls.map(([props]) => props as { ref: (node: unknown) => void; testID?: string }).find(({ testID }) => testID !== 'inner');
    const sent = vi.fn();
    const box = { measureInWindow: (say: (...box: number[]) => void) => say(0, 0, 320, 100), scrollTo: sent };
    const content = { measureInWindow: (say: (...box: number[]) => void) => say(0, 0, 320, 1000) };
    act(() => page?.ref({ ...box, getInnerViewRef: () => content }));
    const moved = stand(field, scrollersOf(field)[0] as Element);
    await act(async () => layoutOf(true)({ nativeEvent: { layout: { height: 300 } } }));
    await waitFor(() => expect(moved.sentTo).toBe(348));
    expect(sent).not.toHaveBeenCalled();
  });

  it('still hands the host its ref, its focus and its layout', async () => {
    const ref = React.createRef<ScrollView>();
    const onFocus = vi.fn();
    const onLayout = vi.fn();
    render(<FieldScrollView ref={ref} onFocus={onFocus} onLayout={onLayout}><TextInput testID="field" /></FieldScrollView>);
    await laidOut(640);
    act(() => TextInput.State.focusTextInput(screen.getByTestId('field') as never));
    expect(ref.current).toBe(scrollersOf(screen.getByTestId('field'))[0]);
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(onLayout).toHaveBeenCalledWith({ nativeEvent: { layout: { height: 640 } } });
  });
});

describe('an overlay written inside a form and a scroller', () => {
  /** What the probe says: the scrollers around it, and whether the form still is. */
  const OVERLAYS: Record<string, [React.ReactElement, string]> = {
    Dialog: [<Dialog key="d" open><Probe /></Dialog>, '1 fora'],
    Modal: [<Modal key="m" open><Probe /></Modal>, '1 fora'],
    StackedModal: [<StackedModal key="s" open onClose={nothing} navigationTitle="Editar" backLabel="Voltar" closeLabel="Fechar"><Probe /></StackedModal>, '1 fora'],
    'UsableModal as a sheet': [<UsableModal key="u" open onClose={nothing} layout="sheet" {...modalCopy}><Probe /></UsableModal>, '1 fora'],
    Popover: [<Popover key="p" open anchorEl={anchor as never}><Probe /></Popover>, '1 fora'],
    'Popover nonModal': [<Popover key="pn" nonModal open anchorEl={anchor as never}><Probe /></Popover>, '0 fora'],
    ToastHost: [<ToastHost key="th" position="top-right"><Probe /></ToastHost>, '0 fora'],
    DropdownMenu: [<DropdownMenu key="dm" open items={[{ id: 'edit', label: 'Editar', icon: <Probe /> }]} trigger={<View {...anchor as object} />} />, '0 fora'],
    'Portal in a Modal': [<Modal key="pm" open><Portal><Probe /></Portal></Modal>, '0 fora'],
    'Portal under a PortalHost': [<PortalHost key="ph"><Portal><Probe /></Portal></PortalHost>, '0 fora'],
    Drawer: [<Drawer key="dr" open onClose={nothing}><Probe /></Drawer>, '1 fora'],
    TopLayer: [<TopLayer key="t" open onClose={nothing} label="Câmera"><Probe /></TopLayer>, '0 fora'],
    FixedLayer: [<FixedLayer key="f"><Probe /></FixedLayer>, '0 fora'],
    'FixedLayer disablePortal': [<FixedLayer key="fp" disablePortal><Probe /></FixedLayer>, '0 dentro'],
    'AppHeader fixed': [<AppHeader key="a" position="fixed" actions={<Probe />} />, '0 dentro'],
    'AppHeader in the page': [<AppHeader key="as" position="static" actions={<Probe />} />, '1 dentro'],
    'Sidebar floating': [<Sidebar key="sf" variant="floating"><Probe /></Sidebar>, '0 dentro'],
    'Sidebar in the page': [<Sidebar key="sp"><Probe /></Sidebar>, '1 dentro'],
    'TableFilter.Panel over the list': [filter(null, <Probe />), '1 dentro'],
  };

  it.each(Object.entries(OVERLAYS))('%s', async (_name, [ui, said]) => {
    render(
      <FormScopeProvider value={{ submit: nothing }}>
        <FieldScrollView>{ui}</FieldScrollView>
      </FormScopeProvider>,
    );
    expect(await screen.findByTestId('around')).toHaveTextContent(said);
  });

  it('TableFilter.Panel beside the list is in the page', () => {
    vi.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({ width: 1280, height: 800, scale: 1, fontScale: 1 });
    render(<FieldScrollView>{filter(null, <Probe />)}</FieldScrollView>);
    expect(screen.getByTestId('around')).toHaveTextContent('2 fora');
  });
});
