/**
 * The list a field being typed in offers: where it is drawn, what closes it and
 * what it says. jsdom lays nothing out, so the boxes are given by test id.
 */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, BackHandler, Keyboard, Platform, Text, TextInput, View } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FieldWithList } from './FieldWithList.native';
import type { FieldListRow, FieldWithListProps } from './FieldWithList.types.native';
import { measureInWindowLate } from '../../../__tests__/device-host.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { blend } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import { raisedEdgeColor } from '../../../tokens/raised-paper.core';
import { PortalHost } from '../../utility/Portal/PortalHost.native';
import { Dialog } from '../../feedback/Dialog/Dialog.native';

/** Through the prototype: the flakiness lint flags `.focus()` (as `Tabs`' tests do). */
const focusOn = (element: HTMLElement) => HTMLElement.prototype.focus.call(element);

/** Recorded because react-native-web has no keyboard for `keyboardShouldPersistTaps` to act on (as `Popover`'s tests do). */
const scrollView = vi.fn<(props: object) => void>();

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  // VoiceOver's escape goes up the views to the first that answers, as a DOM event does. No browser event is
  // like it, and react-native-web drops the prop, so it is driven here through one nothing else listens for.
  const View = ({ onAccessibilityEscape, ...props }: React.ComponentProps<typeof actual.View>) =>
    React.createElement(actual.View, { ...props, onContextMenu: onAccessibilityEscape } as object);
  const ScrollView = React.forwardRef<unknown, object>(function ScrollView(props, ref) {
    scrollView(props);
    return React.createElement(actual.ScrollView as React.ElementType, { ...props, ref });
  });
  return { ...actual, ScrollView, View, Platform: { ...actual.Platform, get OS() { return actual.Platform.OS; } } };
});

type Box = [x: number, y: number, width: number, height: number];
let boxes: Record<string, Box>;
const moveField = (y: number): void => void (boxes.field = [16, y, 358, 56]);

/** A view's box: its own when the test gave one, else that of the nearest view inside it that has one. */
function boxOf(element: Element): Box {
  const ids = [element, ...element.querySelectorAll('[data-testid]')].map((each) => each.getAttribute('data-testid'));
  const known = ids.find((id) => id !== null && boxes[id] !== undefined);
  return boxes[known ?? ''] ?? [0, 0, 0, 0];
}

const backs = new Set<() => boolean | null | undefined>();
const back = (): boolean => [...backs].reverse().some((handler) => handler() === true);

beforeEach(() => {
  boxes = { field: [16, 100, 358, 56], 'row-0': [16, 0, 358, 900] };
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function box(this: Element) {
    // The layer holds the paper, and is as large as the window.
    const isLayer = this.querySelectorAll('[data-testid$="paper"]').length > 0;
    const [x, y, width, height] = isLayer ? [0, 0, 390, 800] : boxOf(this);
    return { x, y, left: x, top: y, width, height, right: x + width, bottom: y + height, toJSON: () => '' };
  });
  backs.clear();
  vi.spyOn(BackHandler, 'addEventListener').mockImplementation((_name, handler) => {
    backs.add(handler);
    return { remove: () => void backs.delete(handler) };
  });
});
afterEach(() => vi.restoreAllMocks());

const picked = vi.fn();
beforeEach(() => picked.mockReset());

const row = (index: number, extra: Partial<FieldListRow> = {}): FieldListRow => ({
  key: String(index),
  id: `opt-${index}`,
  content: <Text>{`Opção ${index}`}</Text>,
  selected: false,
  onPick: () => picked(index),
  testID: `row-${index}`,
  ...extra,
});

function Subject({ name = '', onDismiss, ...props }: Partial<FieldWithListProps> & { name?: string }): React.JSX.Element {
  const [open, setOpen] = React.useState(true);
  return (
    <FieldWithList
      open={open}
      onDismiss={() => {
        onDismiss?.();
        setOpen(false);
      }}
      listId={`${name}list`}
      rows={[row(0), row(1)]}
      activeIndex={-1}
      query=""
      spoken="2 opções"
      paperTestID={`${name}paper`}
      {...props}
    >
      <TextInput
        testID={`${name}field`}
        onKeyPress={({ nativeEvent }) => {
          if (nativeEvent.key === 'Escape') setOpen(false);
        }}
      />
    </FieldWithList>
  );
}

const draw = (node: React.ReactNode, host = true) =>
  render(<UiProvider>{host ? <PortalHost>{node}</PortalHost> : node}</UiProvider>);
const styleOf = (id: string) => screen.getByTestId(id).style;
const placed = (id = 'paper') => waitFor(() => expect(styleOf(id).opacity).not.toBe('0'));
const touch = (target: Element) => {
  const finger = { identifier: 0, target, pageX: 1, pageY: 1, clientX: 1, clientY: 1, force: 0 };
  fireEvent.touchStart(target, { touches: [finger], changedTouches: [finger], targetTouches: [finger] });
  fireEvent.touchEnd(target, { touches: [], changedTouches: [finger], targetTouches: [] });
};

/** The mouse is where the row is: a browser tells the row only when its style lets it take the pointer. */
const mouseIsOver = (id: string) => {
  const target = screen.getByTestId(id);
  if (getComputedStyle(target).pointerEvents === 'none') return;
  fireEvent.pointerEnter(target);
  fireEvent.mouseEnter(target);
};

describe('where the list is drawn', () => {
  it('is over the page, out of a clipping ancestor, on its field', async () => {
    draw(<View testID="clip" style={{ overflow: 'hidden' }}><Subject /></View>);
    expect(within(screen.getByTestId('clip')).queryAllByTestId('paper')).toHaveLength(0);
    expect(screen.getByTestId('portal-host-layer')).toContainElement(screen.getByTestId('paper'));
    // The ids a field names exist before the list has a place.
    expect(document.getElementById('list')).toHaveAttribute('role', 'listbox');
    expect(document.getElementById('opt-1')).toHaveAttribute('role', 'option');
    await placed();
    expect(styleOf('paper')).toMatchObject({ left: '16px', top: '156px', width: '358px', maxHeight: '300px' });
  });

  it('follows its field, with no event to tell it that the field moved', async () => {
    draw(<Subject />);
    await placed();
    moveField(40);
    await waitFor(() => expect(styleOf('paper').top).toBe('96px'));
  });

  it('opens above a keyboard that was already up', async () => {
    Object.assign(Keyboard, { metrics: () => ({ screenX: 0, screenY: 400, width: 390, height: 400 }) });
    draw(<Subject />);
    await placed();
    expect(styleOf('paper').maxHeight).toBe('236px');
    Object.assign(Keyboard, { metrics: undefined });
  });

  it('is under its field in the page where no host is mounted', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('android');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { container } = draw(<Subject />, false);
    expect(container).toContainElement(screen.getByTestId('paper'));
    expect(styleOf('paper').maxHeight).toBe('300px');
    expect(styleOf('paper').position).not.toBe('absolute');
    fireEvent.click(screen.getByTestId('row-1'));
    expect(picked).toHaveBeenCalledWith(1);
    act(() => void expect(back()).toBe(true));
    expect(screen.queryAllByTestId('paper')).toHaveLength(0);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('PortalHost'));
  });

  it('drops a measure that answers after the list is gone', async () => {
    measureInWindowLate();
    const late: Array<() => void> = [];
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(((run: () => void) => late.push(run)) as never);
    const errors = vi.spyOn(console, 'error');
    const { unmount } = draw(<Subject />);
    unmount();
    vi.mocked(globalThis.setTimeout).mockRestore();
    expect(late.length).toBeGreaterThan(0);
    act(() => late.forEach((run) => run()));
    expect(errors).not.toHaveBeenCalled();
    expect(screen.queryAllByTestId('paper')).toHaveLength(0);
  });
});

describe('rows', () => {
  it('tell of the mouse only once the list has its place', async () => {
    measureInWindowLate();
    const onHover = vi.fn();
    draw(<Subject onHover={onHover} />);
    expect(styleOf('paper').opacity).toBe('0');
    mouseIsOver('row-1');
    expect(onHover).not.toHaveBeenCalled();
    await placed();
    mouseIsOver('row-1');
    expect(onHover).toHaveBeenCalledExactlyOnceWith(1);
  });

  it('picks on the first press and leaves the focus in the field', async () => {
    draw(<Subject />);
    const field = screen.getByTestId('field');
    focusOn(field);
    const target = screen.getByTestId('row-0');
    expect(fireEvent.mouseDown(target)).toBe(false);
    fireEvent.click(target);
    expect(picked).toHaveBeenCalledExactlyOnceWith(0);
    await waitFor(() => expect(field).toHaveFocus());
  });

  it('picks on the first tap while the keyboard is up', () => {
    draw(<Subject />);
    expect(scrollView).toHaveBeenLastCalledWith(expect.objectContaining({ keyboardShouldPersistTaps: 'handled' }));
  });

  it('are never too short for a finger', () => {
    draw(<Subject />);
    expect(styleOf('row-0').minHeight).toBe('40px');
  });

  it("washes the field's value more than the row the cursor is on, and most with the cursor on it", () => {
    const alphaOf = (id: string) => Number(/, ([\d.]+)\)$/.exec(styleOf(id).backgroundColor)?.[1]);
    const rows = [row(0, { chosen: true }), row(1), row(2)];
    const at = (activeIndex: number) => <UiProvider><Subject rows={rows} activeIndex={activeIndex} /></UiProvider>;
    const { rerender } = render(at(1));
    const [chosen, active] = [alphaOf('row-0'), alphaOf('row-1')];
    expect(chosen).toBeGreaterThan(active);
    expect(active).toBeGreaterThan(alphaOf('row-2'));
    rerender(at(0));
    expect(alphaOf('row-0')).toBeGreaterThan(chosen);
  });

  it('are out of the Tab order in a browser, with the list that scrolls them: Tab leaves the field for the next one', () => {
    draw(<Subject listTestID="listbox" />);
    expect(screen.getByTestId('row-0')).toHaveAttribute('tabindex', '-1');
    expect(screen.getByTestId('listbox')).toHaveAttribute('tabindex', '-1');
  });

  it.each(['ios', 'android'] as const)('stay in reach of a keyboard attached to a device, on %s', (os) => {
    Object.assign(AccessibilityInfo, { announceForAccessibilityWithOptions: vi.fn() });
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue(os);
    draw(<Subject />, false);
    expect(screen.getByTestId('row-0')).toHaveAttribute('tabindex', '0');
    expect(scrollView).toHaveBeenLastCalledWith(expect.objectContaining({ tabIndex: undefined }));
  });

  it.each([-1, 0])('go back to the first one when the text they answer changes, and not when they change alone, with the cursor on %i', (activeIndex) => {
    const at = (query: string, count: number) => (
      <UiProvider>
        <Subject listTestID="listbox" query={query} activeIndex={activeIndex} rows={[0, 1, 2].slice(0, count).map((index) => row(index))} />
      </UiProvider>
    );
    const { rerender } = render(at('a', 2));
    const list = screen.getByTestId('listbox');
    fireEvent.scroll(list, { target: { scrollTop: 120 } });
    rerender(at('a', 3));
    expect(list).toHaveProperty('scrollTop', 120);
    rerender(at('ab', 2));
    expect(list).toHaveProperty('scrollTop', 0);
  });

  it('says a disabled option is one and never picks it', () => {
    draw(<Subject rows={[row(0, { disabled: true }), row(1, { selected: true })]} />);
    const [disabled, chosen] = screen.getAllByRole('option');
    fireEvent.click(disabled as HTMLElement);
    expect(picked).not.toHaveBeenCalled();
    expect(disabled).toHaveAttribute('aria-disabled', 'true');
    expect(chosen).toHaveAttribute('aria-selected', 'true');
  });

  it('draws a message with no rows', () => {
    draw(<Subject rows={[]} message={{ text: 'Carregando...', busy: true, testID: 'message' }} />);
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.getByTestId('message')).toHaveTextContent('Carregando...');
    expect(within(screen.getByRole('listbox')).getByText('Carregando...')).toBeInTheDocument();
  });

  it('lets a message of one long word break inside the list', () => {
    draw(<Subject rows={[]} message={{ text: 'x'.repeat(60) }} />);
    expect(screen.getByText('x'.repeat(60)).style).toMatchObject({ flexShrink: '1', minWidth: '0px' });
  });
});

describe('ways out', () => {
  it('stays for a touch in the field or in itself, and closes for one anywhere else', () => {
    draw(<><Subject /><Text>Outra seção</Text></>);
    touch(screen.getByTestId('field'));
    touch(screen.getByTestId('row-0'));
    expect(screen.getByTestId('paper')).toBeInTheDocument();
    touch(screen.getByText('Outra seção'));
    expect(screen.queryAllByTestId('paper')).toHaveLength(0);
  });

  it('closes one field list for a touch in another field', () => {
    draw(<><Subject name="a-" /><Subject name="b-" /></>);
    touch(screen.getByTestId('b-field'));
    expect(screen.queryAllByTestId('a-paper')).toHaveLength(0);
    expect(screen.getByTestId('b-paper')).toBeInTheDocument();
  });

  it.each(['field', 'row-1'])("closes on VoiceOver's escape from the %s, picking nothing, and only while it is open", (from) => {
    const dismissed = vi.fn();
    const { rerender } = draw(<Subject onDismiss={dismissed} />);
    fireEvent.contextMenu(screen.getByTestId(from));
    expect(dismissed).toHaveBeenCalledOnce();
    expect(picked).not.toHaveBeenCalled();
    rerender(<UiProvider><PortalHost><Subject open={false} onDismiss={dismissed} /></PortalHost></UiProvider>);
    fireEvent.contextMenu(screen.getByTestId('field'));
    expect(dismissed).toHaveBeenCalledOnce();
  });

  it('listens for no Back in a browser, which has none', () => {
    draw(<Subject />);
    expect(backs.size).toBe(0);
  });

  it('takes Back only while it is open', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('android');
    draw(<Subject />);
    act(() => void expect(back()).toBe(true));
    expect(screen.queryAllByTestId('paper')).toHaveLength(0);
    expect(back()).toBe(false);
  });

  it("is what the dialog's own Back closes first", () => {
    const closeDialog = vi.fn();
    render(
      <UiProvider>
        <Dialog open onClose={closeDialog} title="Editar"><Subject /></Dialog>
      </UiProvider>,
    );
    // Android gives Back to the `Modal`, not to the field: react-native-web's `Modal` asks to close on this key.
    const askToClose = () => fireEvent.keyUp(document, { key: 'Escape' });
    askToClose();
    expect(screen.queryAllByTestId('paper')).toHaveLength(0);
    expect(closeDialog).not.toHaveBeenCalled();
    askToClose();
    expect(closeDialog).toHaveBeenCalledOnce();
  });

  it('is what one Escape closes in a dialog, and the dialog is what the next one closes', () => {
    const closeDialog = vi.fn();
    render(
      <UiProvider>
        <Dialog open onClose={closeDialog} title="Editar"><Subject /></Dialog>
      </UiProvider>,
    );
    const field = screen.getByTestId('field');
    const escape = () => {
      fireEvent.keyDown(field, { key: 'Escape' });
      fireEvent.keyUp(field, { key: 'Escape' });
    };
    expect(screen.getByRole('dialog')).toContainElement(screen.getByTestId('paper'));
    escape();
    expect(screen.queryAllByTestId('paper')).toHaveLength(0);
    expect(closeDialog).not.toHaveBeenCalled();
    escape();
    expect(closeDialog).toHaveBeenCalledOnce();
  });
});

describe('what a screen reader is told', () => {
  it('is spoken outright on iOS, again when it changes, and not once closed', () => {
    const announce = vi.fn();
    Object.assign(AccessibilityInfo, { announceForAccessibilityWithOptions: announce });
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    const { rerender } = draw(<Subject />);
    expect(announce).toHaveBeenLastCalledWith('2 opções', { queue: true });
    rerender(<UiProvider><PortalHost><Subject spoken="1 opção" /></PortalHost></UiProvider>);
    expect(announce).toHaveBeenLastCalledWith('1 opção', { queue: true });
    touch(screen.getByTestId('portal-host-layer'));
    expect(announce).toHaveBeenCalledTimes(2);
  });

  it('is a live region on Android, and no second text in a browser', () => {
    const os = vi.spyOn(Platform, 'OS', 'get').mockReturnValue('android');
    const { unmount } = draw(<Subject />);
    expect(screen.getByText('2 opções').parentElement).toHaveAttribute('aria-live', 'polite');
    unmount();
    os.mockReturnValue('web');
    draw(<Subject />);
    expect(screen.queryAllByText('2 opções')).toHaveLength(0);
  });
});

describe('the paper of the list (FUT-7379)', () => {
  const paperIn = (mode: 'dark' | 'light'): { paper: string; style: CSSStyleDeclaration } => {
    const theme = createUiTheme({ mode });
    render(<UiProvider theme={theme}><PortalHost><Subject /></PortalHost></UiProvider>);
    return { paper: theme.palette.background.paper, style: getComputedStyle(screen.getByTestId('paper')) };
  };

  it('is the theme\'s plain paper by night, with a ring in the colour the washed one had', () => {
    const { paper, style } = paperIn('dark');
    expect(blend(paper, style.backgroundColor, 1)).toBe(blend(paper, paper, 1));
    expect(style.boxShadow).toContain(raisedEdgeColor(paper, 8));
  });

  it('has no ring by day', () => {
    const { paper, style } = paperIn('light');
    expect(style.boxShadow).not.toContain('0px 0px 0px 1px');
    expect(style.boxShadow).not.toContain(raisedEdgeColor(paper, 8));
    expect(style.boxShadow).not.toBe('');
  });
});
