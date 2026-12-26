import { act, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { ScrollView, TextInput } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AlertDialog, type AlertDialogProps } from './index.native';

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  return { ...actual, ScrollView: vi.fn((props) => React.createElement(actual.ScrollView, props)) };
});

/**
 * Which text field is the dialog's own, and where it stands as the dialog
 * opens. jsdom lays nothing out, so each test stands the boxes itself.
 */
const tree = (props: Partial<AlertDialogProps> = {}): React.ReactElement => (
  <AlertDialog open title="Remover a comanda 12?" description="Os itens saem da mesa." {...props} />
);
const part = (suffix: string): HTMLElement => screen.getByTestId(`alert-dialog-${suffix}`);
const paper = (): HTMLElement => screen.getByTestId('alert-dialog');

afterEach(() => {
  vi.restoreAllMocks();
});

describe('AlertDialog (native) with a field behind it that took the focus after it opened', () => {
  /** A device goes on naming the field as a button takes the focus; a browser does not. */
  const focusBehind = (): void => {
    vi.spyOn(TextInput.State, 'currentlyFocusedField').mockReturnValue(document.createElement('input') as never);
  };

  it('takes the focus itself when the button that has it turns inactive', async () => {
    const { rerender } = render(tree());
    await waitFor(() => expect(part('confirm-button')).toHaveFocus());
    focusBehind();
    act(() => HTMLElement.prototype.focus.call(part('cancel-button')));
    await waitFor(() => expect(part('cancel-button')).toHaveFocus());
    rerender(tree({ loading: true }));
    await waitFor(() => expect(paper()).toHaveFocus());
  });
});

type Scrolls = HTMLElement & { scrollTo: ReturnType<typeof vi.fn> };

const stand = (node: Element, top: number, height: number): void => {
  Object.assign(node, { getBoundingClientRect: () => new DOMRect(0, top, 320, height) });
};
const standScroller = (node: HTMLElement, top: number, height: number, length: number): Scrolls => {
  stand(node, top, height);
  stand(node.firstElementChild as Element, top, length);
  return Object.assign(node, { scrollTo: vi.fn() }) as Scrolls;
};

interface Handlers {
  testID?: string;
  onLayout: (event: { nativeEvent: { layout: { height: number } } }) => void;
  onContentSizeChange: (width: number, height: number) => void;
}
const handlers = (testID?: string): Handlers =>
  vi.mocked(ScrollView as unknown as ReturnType<typeof vi.fn>).mock.calls
    .map(([props]) => props as Handlers)
    .filter((props) => props.testID === testID)
    .at(-1) as Handlers;

describe('AlertDialog (native) that opens on a field of its own, in a window too short for it', () => {
  /** Runs `change`, then the frames it asked for. */
  const settle = async (change: () => void): Promise<void> => {
    const frames: FrameRequestCallback[] = [];
    const held = vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((run) => frames.push(run));
    await act(async () => change());
    await act(async () => frames.forEach((run) => run(0)));
    held.mockRestore();
  };
  const lay = (node: Element, height: number): void => {
    const { __reactLayoutHandler: tell } = node as unknown as {
      __reactLayoutHandler: (event: { nativeEvent: { layout: { height: number } } }) => void;
    };
    tell({ nativeEvent: { layout: { height } } });
  };
  /** The heights come last of all with the words. */
  const measureAll = async (words = 400): Promise<void> => {
    await settle(() => lay(part('title').parentElement as Element, 64));
    await settle(() => lay(part('actions').parentElement?.parentElement as Element, 80));
    await settle(() => handlers().onLayout({ nativeEvent: { layout: { height: 184 } } }));
    await settle(() => handlers('alert-dialog-content').onContentSizeChange(320, words));
  };

  /** The words show 40 of their 400, and the field is at 200 of them. */
  const standAll = (): { column: Scrolls; words: Scrolls } => {
    const words = standScroller(part('content'), 64, 40, 400);
    const column = standScroller(part('title').parentElement?.parentElement?.parentElement as HTMLElement, 0, 184, 184);
    const field = screen.queryByLabelText('PIN');
    if (field) stand(field, 264, 40);
    return { column, words };
  };

  const pin = <TextInput aria-label="PIN" autoFocus />;

  it('shows the field once everything is measured, and then keeps the place the person scrolled to', async () => {
    render(tree({ confirmDisabled: true, children: pin }));
    const { column, words } = standAll();
    await waitFor(() => expect(screen.getByLabelText('PIN')).toHaveFocus());
    expect(words.scrollTo).not.toHaveBeenCalled();
    await measureAll();
    // As high as its box, so its top goes to the top of the words.
    expect(words.scrollTo.mock.calls).toEqual([[{ y: 200, animated: false }]]);
    expect(column.scrollTo).not.toHaveBeenCalled();
    words.scrollTo.mockClear();
    await measureAll(500);
    expect(words.scrollTo).not.toHaveBeenCalled();
  });

  it('scrolls nothing with the confirm off and no such field', async () => {
    render(tree({ confirmDisabled: true, children: <TextInput aria-label="PIN" /> }));
    const { column, words } = standAll();
    await waitFor(() => expect(paper()).toHaveFocus());
    await measureAll();
    expect(words.scrollTo).not.toHaveBeenCalled();
    expect(column.scrollTo).not.toHaveBeenCalled();
  });
});
