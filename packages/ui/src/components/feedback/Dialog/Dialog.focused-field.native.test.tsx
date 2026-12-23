import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { ScrollView, Text, TextInput } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { DialogProps } from './Dialog.types.native';
import { Dialog, DialogActions, DialogContent } from './index.native';
import type { ConfirmActionCopy } from '../../../copy';
import { DateRangePicker } from '../../form/DateRangePicker/index.native';
import { PickerSheet } from '../../form/PickerSheet/index.native';
import { Drawer, DrawerContent } from '../../layout/Drawer/index.native';
import { ConfirmAction } from '../ConfirmAction/index.native';
import { UsableModal } from '../UsableModal/index.native';

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  return { ...actual, ScrollView: vi.fn((props) => React.createElement(actual.ScrollView, props)) };
});

/**
 * WHERE THE FOCUSED FIELD ENDS UP WHEN THE KEYBOARD TAKES THE ROOM.
 *
 * jsdom lays nothing out, so each test stands the scrollers and the fields in
 * the window itself. What is asked afterwards is what a person sees: whether
 * the field is inside the visible body, and what did not move.
 */
const scrollView = vi.mocked(ScrollView as unknown as ReturnType<typeof vi.fn>);

interface ScrollerProps {
  testID?: string;
  keyboardShouldPersistTaps?: string;
  onLayout?: (event: { nativeEvent: { layout: { height: number } } }) => void;
}

/** What the scroller with this id was last drawn with; a raw body's has none. */
const propsOf = (testID?: string): ScrollerProps =>
  scrollView.mock.calls.map(([props]) => props as ScrollerProps).filter((props) => props.testID === testID).at(-1) ?? {};

interface Body {
  top: number;
  height: number;
  offset: number;
}

const place = (node: Element, top: () => number, height: () => number): void => {
  Object.assign(node, { getBoundingClientRect: () => new DOMRect(0, top(), 320, height()) });
};

/** Stands a scroller at `top`, `height` tall, over content `length` tall. It scrolls when told to. */
function standBody(node: Element, { top, height, length }: { top: number; height: number; length: number }): Body {
  const body: Body = { top, height, offset: 0 };
  place(node, () => body.top, () => body.height);
  place(node.firstElementChild as Element, () => body.top - body.offset, () => length);
  Object.assign(node, {
    scrollTo: ({ y }: { y: number }) => {
      body.offset = y;
    },
  });
  return body;
}

/** A person scrolls the body to `y`. */
const scrollByHand = (body: Body, y: number): void => {
  body.offset = y;
};

/** Stands a field 40 tall, `y` down the content of `body`. */
function standField(label: string, body: Body, y: number): HTMLElement {
  const field = screen.getByLabelText(label);
  place(field, () => body.top - body.offset + y, () => 40);
  return field;
}

const focus = (field: HTMLElement): void => act(() => TextInput.State.focusTextInput(field as never));

/** An overlay takes the focus to itself as it opens; only then does the field keep it. */
const focusOnceOpen = (field: HTMLElement): Promise<void> =>
  waitFor(() => {
    focus(field);
    expect(document.activeElement).toBe(field);
  });

/** Runs `change`, then the frame a scroll waits for. */
async function throughFrame(change: () => void): Promise<void> {
  const frames: FrameRequestCallback[] = [];
  const held = vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((run) => frames.push(run));
  try {
    await act(async () => change());
    await act(async () => frames.forEach((run) => run(0)));
  } finally {
    held.mockRestore();
  }
}

/** The body is laid out `height` tall. */
const roomIs = (body: Body, height: number, testID?: string): Promise<void> =>
  throughFrame(() => {
    body.height = height;
    propsOf(testID).onLayout?.({ nativeEvent: { layout: { height } } });
  });

const isInside = (field: HTMLElement, body: Body): boolean => {
  const { top, bottom } = field.getBoundingClientRect();
  return top >= body.top && bottom <= body.top + body.height;
};

const COPY: ConfirmActionCopy = {
  cancel: 'Cancelar',
  defaultError: 'Não deu certo.',
  irreversible: 'Não dá para desfazer.',
  typeToConfirm: (word) => `Digite ${word} para confirmar`,
};

const CONTENT = 'dialog-content';
const FIELD = 'Motivo';
const field = <TextInput aria-label={FIELD} />;

beforeEach(() => {
  scrollView.mockClear();
});

/** An open dialog with a field 500 down a body that shows it, 640 tall. */
async function openWithField(ui: React.ReactElement, testID?: string): Promise<{ input: HTMLElement; body: Body }> {
  render(ui);
  const node = testID ? screen.getByTestId(testID) : (screen.getByTestId('d').lastElementChild as Element);
  const body = standBody(node, { top: 64, height: 640, length: 1000 });
  await roomIs(body, 640, testID);
  const input = standField(FIELD, body, 500);
  await focusOnceOpen(input);
  return { input, body };
}

describe('Dialog (native): the focused field when the keyboard takes the room', () => {
  it.each<[string, Partial<DialogProps>, { dense?: boolean; dividers?: boolean }]>([
    ['the default', {}, {}],
    ['a titled one', { title: 'Recusar pedido' }, {}],
    ['a dense one with dividers', {}, { dense: true, dividers: true }],
    ['a bottom sheet', { variant: 'bottom-sheet' }, {}],
    ['a side panel', { variant: 'side-panel' }, {}],
    ['a fullscreen one', { variant: 'fullscreen' }, {}],
  ])('ends inside the visible body of %s', async (_name, props, content) => {
    const { input, body } = await openWithField(
      <Dialog open {...props}>
        <DialogContent {...content}>{field}</DialogContent>
        <DialogActions>ações</DialogActions>
      </Dialog>,
      CONTENT,
    );
    await roomIs(body, 150, CONTENT);
    expect(isInside(input, body)).toBe(true);
  });

  it('ends inside the visible body of a dialog with no DialogContent', async () => {
    const { input, body } = await openWithField(<Dialog open dataTestId="d">{field}</Dialog>);
    await roomIs(body, 150);
    expect(isInside(input, body)).toBe(true);
  });

  it('ends inside both scrollers when DialogContent comes through a component', async () => {
    const Form = (): React.JSX.Element => <DialogContent>{field}</DialogContent>;
    render(<Dialog open dataTestId="d"><Form /></Dialog>);
    const outer = standBody(screen.getByTestId('d').lastElementChild as Element, { top: 64, height: 640, length: 900 });
    const inner = standBody(screen.getByTestId(CONTENT), { top: 264, height: 300, length: 1000 });
    await roomIs(outer, 640);
    const input = standField(FIELD, inner, 500);
    // The inner scroller stands in the outer one's content.
    place(input, () => inner.top - outer.offset - inner.offset + 500, () => 40);
    await focusOnceOpen(input);
    await roomIs(outer, 150);
    expect(inner.offset).toBe(248);
    expect(isInside(input, outer)).toBe(true);
  });

  it('ends inside the body of a UsableModal sheet', async () => {
    const { input, body } = await openWithField(
      <UsableModal open layout="sheet" onClose={vi.fn()} title="Modal" backLabel="Voltar" closeLabel="Fechar">
        {field}
      </UsableModal>,
      CONTENT,
    );
    await roomIs(body, 150, CONTENT);
    expect(isInside(input, body)).toBe(true);
  });

  it('ends inside the body for the word a ConfirmAction asks for', async () => {
    render(
      <ConfirmAction
        title="Excluir o cardápio?"
        entityName="Cardápio"
        confirmText="Excluir"
        errorText="Não deu para excluir."
        copy={COPY}
        typeToConfirm="EXCLUIR"
        dataTestId="ask"
        onConfirm={vi.fn()}
      >
        {(request) => <Text onPress={request}>abrir</Text>}
      </ConfirmAction>,
    );
    fireEvent.click(screen.getByText('abrir'));
    const body = standBody(screen.getByTestId(CONTENT), { top: 64, height: 640, length: 1000 });
    await roomIs(body, 640, CONTENT);
    const word = screen.getByTestId('ask-type-to-confirm');
    place(word, () => body.top - body.offset + 500, () => 40);
    await focusOnceOpen(word);
    await roomIs(body, 150, CONTENT);
    expect(isInside(word, body)).toBe(true);
  });

  it('ends inside the body for a day of the DateRangePicker', async () => {
    render(
      <Dialog open>
        <DialogContent>
          <DateRangePicker value={{ from: '2026-08-05', to: '2026-08-12' }} onChange={vi.fn()} testID="drp" />
        </DialogContent>
      </Dialog>,
    );
    const body = standBody(screen.getByTestId(CONTENT), { top: 64, height: 640, length: 700 });
    await roomIs(body, 640, CONTENT);
    const to = screen.getByTestId('drp-to');
    place(to, () => body.top - body.offset + 600, () => 40);
    await focusOnceOpen(to);
    await roomIs(body, 150, CONTENT);
    expect(isInside(to, body)).toBe(true);
  });

  it('follows the focus to another field, and does it again when the keyboard comes back', async () => {
    const { input, body } = await openWithField(
      <Dialog open>
        <DialogContent>
          {field}
          <TextInput aria-label="Valor" />
        </DialogContent>
      </Dialog>,
      CONTENT,
    );
    const other = standField('Valor', body, 900);
    await roomIs(body, 150, CONTENT);
    expect(isInside(input, body)).toBe(true);

    focus(other);
    // The keyboard of the second field is taller.
    await roomIs(body, 120, CONTENT);
    expect(isInside(other, body)).toBe(true);

    await roomIs(body, 640, CONTENT);
    scrollByHand(body, 0);
    await roomIs(body, 120, CONTENT);
    expect(isInside(other, body)).toBe(true);
  });
});

describe('Dialog (native): what does not move when the room changes', () => {
  it('a field in view already', async () => {
    const { body } = await openWithField(<Dialog open><DialogContent>{field}</DialogContent></Dialog>, CONTENT);
    scrollByHand(body, 450);
    await roomIs(body, 150, CONTENT);
    expect(body.offset).toBe(450);
  });

  it('a body with no field', async () => {
    render(<Dialog open><DialogContent>corpo</DialogContent></Dialog>);
    const body = standBody(screen.getByTestId(CONTENT), { top: 64, height: 640, length: 1000 });
    scrollByHand(body, 200);
    await roomIs(body, 640, CONTENT);
    await roomIs(body, 150, CONTENT);
    expect(body.offset).toBe(200);
  });

  it('a place scrolled to by hand, when the keyboard goes away', async () => {
    const { body } = await openWithField(<Dialog open><DialogContent>{field}</DialogContent></Dialog>, CONTENT);
    await roomIs(body, 150, CONTENT);
    scrollByHand(body, 0);
    await roomIs(body, 300, CONTENT);
    expect(body.offset).toBe(0);
  });

  it('a body the host makes shorter, with all of it in view', async () => {
    render(<Dialog open><DialogContent>{field}</DialogContent></Dialog>);
    const body = standBody(screen.getByTestId(CONTENT), { top: 64, height: 300, length: 100 });
    await roomIs(body, 300, CONTENT);
    await focusOnceOpen(standField(FIELD, body, 30));
    await roomIs(body, 100, CONTENT);
    expect(body.offset).toBe(0);
  });

  it('a dialog closed before the scroll was due', async () => {
    const complain = vi.spyOn(console, 'error');
    const dialog = (open: boolean): React.ReactElement => (
      <Dialog open={open}><DialogContent>{field}</DialogContent></Dialog>
    );
    const { rerender } = render(dialog(true));
    const body = standBody(screen.getByTestId(CONTENT), { top: 64, height: 640, length: 1000 });
    await roomIs(body, 640, CONTENT);
    await focusOnceOpen(standField(FIELD, body, 500));
    await throughFrame(() => {
      propsOf(CONTENT).onLayout?.({ nativeEvent: { layout: { height: 150 } } });
      rerender(dialog(false));
    });
    expect(body.offset).toBe(0);
    expect(complain).not.toHaveBeenCalled();
    complain.mockRestore();
  });

  type Layer = (open: boolean) => React.ReactElement;
  it.each<[string, Layer]>([
    ['Dialog', (open) => <Dialog open={open}><DialogContent dataTestId="over">{field}</DialogContent></Dialog>],
    ['Drawer', (open) => <Drawer open={open} onClose={vi.fn()}><DrawerContent>{field}</DrawerContent></Drawer>],
    [
      'PickerSheet',
      (open) => (
        <PickerSheet
          open={open}
          onClose={vi.fn()}
          onPick={vi.fn()}
          title="Categoria"
          items={[]}
          searchLabel={FIELD}
          searchPlaceholder="Buscar"
          closeLabel="Fechar"
          emptyText={() => "Nada"}
          animated={false}
        />
      ),
    ],
  ])('the dialog under a %s that has the field', async (_name, layer) => {
    const dialog = (open: boolean): React.ReactElement => (
      <Dialog open>
        <DialogContent dataTestId="under">
          <Text>corpo</Text>
          {layer(open)}
        </DialogContent>
      </Dialog>
    );
    const { rerender } = render(dialog(false));
    const under = standBody(screen.getByTestId('under-content'), { top: 64, height: 640, length: 1000 });
    await roomIs(under, 640, 'under-content');
    rerender(dialog(true));
    await focusOnceOpen(standField(FIELD, under, 500));
    await roomIs(under, 150, 'under-content');
    expect(under.offset).toBe(0);
  });

  it('the drawer under a Dialog that has the field, whose own body does move', async () => {
    const drawer = (open: boolean): React.ReactElement => (
      <Drawer open onClose={vi.fn()}>
        <DrawerContent dataTestId="under">
          <Dialog open={open}><DialogContent>{field}</DialogContent></Dialog>
        </DrawerContent>
      </Drawer>
    );
    const { rerender } = render(drawer(false));
    const under = standBody(screen.getByTestId('under'), { top: 0, height: 120, length: 2000 });
    rerender(drawer(true));
    const body = standBody(screen.getByTestId(CONTENT), { top: 64, height: 640, length: 1000 });
    await roomIs(body, 640, CONTENT);
    const input = standField(FIELD, body, 500);
    await focusOnceOpen(input);
    await roomIs(body, 150, CONTENT);
    expect(isInside(input, body)).toBe(true);
    expect(under.offset).toBe(0);
  });
});

describe('Dialog (native): its scrollers and the host', () => {
  it.each<[string, React.ReactElement, string | undefined]>([
    ['DialogContent', <DialogContent key="c">corpo</DialogContent>, CONTENT],
    ['raw children', <Text key="r">corpo</Text>, undefined],
  ])('lets the first tap through while the keyboard is up, around %s', (_name, children, testID) => {
    render(<Dialog open>{children}</Dialog>);
    expect(propsOf(testID).keyboardShouldPersistTaps).toBe('handled');
  });

  it("keeps the host's own onFocus, onLayout and ref on DialogContent", async () => {
    const onFocus = vi.fn();
    const onLayout = vi.fn();
    const ref = React.createRef<ScrollView>();
    const own = { ref, onFocus, onLayout };
    const { input, body } = await openWithField(
      <Dialog open><DialogContent {...own}>{field}</DialogContent></Dialog>,
      CONTENT,
    );
    onLayout.mockClear();
    await roomIs(body, 150, CONTENT);
    expect(isInside(input, body)).toBe(true);
    expect(onFocus).toHaveBeenCalled();
    expect(onLayout).toHaveBeenCalledOnce();
    expect(ref.current).toBe(screen.getByTestId(CONTENT));
  });
});
