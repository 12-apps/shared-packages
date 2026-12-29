/**
 * An overlay written in something that can be pressed. A browser's click bubbles
 * through React's tree, out of the `Modal`, to whatever the overlay is written in.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ModalLayer } from './modal-layer.native';
import { pressWithMouse, tap } from '../__tests__/press.native';
import { AlertDialog } from '../components/data-display/AlertDialog/index.native';
import { Sheet } from '../components/data-display/Sheet/index.native';
import { Dialog } from '../components/feedback/Dialog/index.native';
import { Drawer } from '../components/layout/Drawer/index.native';
import { Portal } from '../components/utility/Portal/index.native';

const noop = (): void => undefined;

interface Overlay {
  name: string;
  paperId: string;
  backdropId: string;
  draw: (children: React.ReactNode, onClose?: () => void) => React.JSX.Element;
}

const OVERLAYS: Overlay[] = [
  {
    name: 'Drawer',
    paperId: 'o-paper',
    backdropId: 'o-backdrop',
    draw: (children, onClose = noop) => <Drawer open onClose={onClose} dataTestId="o">{children}</Drawer>,
  },
  {
    name: 'Sheet',
    paperId: 'o-paper',
    backdropId: 'o-backdrop',
    draw: (children, onClose) => <Sheet open onOpenChange={onClose} title="Item" dataTestId="o">{children}</Sheet>,
  },
  {
    name: 'AlertDialog',
    paperId: 'o',
    backdropId: 'o-backdrop',
    draw: (children, onClose) => <AlertDialog open onClose={onClose} title="Item" dataTestId="o">{children}</AlertDialog>,
  },
  {
    name: 'Dialog',
    paperId: 'o',
    backdropId: 'o-backdrop',
    draw: (children, onClose) => <Dialog open onClose={onClose} title="Item" dataTestId="o">{children}</Dialog>,
  },
];

/** Where a browser sends the click of a drag: to the closest element that holds both of its ends. */
function dragFrom(start: HTMLElement, end: HTMLElement): void {
  let both: HTMLElement | null = start;
  while (both && !both.contains(end)) both = both.parentElement;
  if (!both) throw new Error('nothing holds both ends of the drag');
  fireEvent.mouseDown(start);
  fireEvent.mouseUp(end);
  fireEvent.click(both);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe.each(OVERLAYS)('$name (native), written in a Pressable', ({ paperId, backdropId, draw }) => {
  const show = (children: React.ReactNode, onClose?: () => void): ReturnType<typeof vi.fn> => {
    const card = vi.fn();
    render(<Pressable testID="card" onPress={card}>{draw(children, onClose)}</Pressable>);
    return card;
  };

  it('keeps a click on its paper from the Pressable, which still answers its own', () => {
    const card = show(<Text>Corpo</Text>);
    pressWithMouse(screen.getByTestId(paperId));
    pressWithMouse(screen.getByText('Corpo'));
    expect(card).not.toHaveBeenCalled();
    pressWithMouse(screen.getByTestId('card'));
    expect(card).toHaveBeenCalledTimes(1);
  });

  it('keeps the click of a drag that begins on its paper and ends outside', () => {
    const onClose = vi.fn();
    const card = show(<Text>Corpo</Text>, onClose);
    dragFrom(screen.getByTestId(paperId), screen.getByTestId(backdropId));
    expect(card).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes once on its backdrop, and the Pressable hears nothing', () => {
    const onClose = vi.fn();
    const card = show(<Text>Corpo</Text>, onClose);
    pressWithMouse(screen.getByTestId(backdropId));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(card).not.toHaveBeenCalled();
  });

  it('lets a button on its paper act once, by mouse and by touch', () => {
    const save = vi.fn();
    const card = show(<Pressable testID="button" role="button" onPress={save}><Text>Salvar</Text></Pressable>);
    pressWithMouse(screen.getByTestId('button'));
    expect(save).toHaveBeenCalledTimes(1);
    if (tap(screen.getByTestId('button')).clickFollows) fireEvent.click(screen.getByTestId('button'));
    expect(save).toHaveBeenCalledTimes(2);
    expect(card).not.toHaveBeenCalled();
  });
});

describe('ModalLayer (native), written in a Pressable', () => {
  const show = (children: React.ReactNode): { card: ReturnType<typeof vi.fn>; dismiss: ReturnType<typeof vi.fn> } => {
    const card = vi.fn();
    const dismiss = vi.fn();
    render(
      <Pressable testID="card" onPress={card}>
        <ModalLayer open onRequestDismiss={dismiss} backdrop={{ testID: 'b' }} layerStyle={{ flex: 1 }} liftStyle={() => null}>
          <View testID="paper">{children}</View>
        </ModalLayer>
      </Pressable>,
    );
    return { card, dismiss };
  };

  it('keeps a click on what a portal draws beside the paper', () => {
    const { card } = show(<Portal><Text>Opção</Text></Portal>);
    const option = screen.getByText('Opção');
    expect(screen.getByTestId('portal-host-layer')).toContainElement(option);
    pressWithMouse(option);
    expect(card).not.toHaveBeenCalled();
  });

  it('leaves a link its own way: the browser follows it', () => {
    const { card } = show(<Text testID="link" {...({ href: '#item' } as object)}>Ver item</Text>);
    expect(screen.getByTestId('link').tagName).toBe('A');
    // `fireEvent` is false when something cancelled the click, which is what would keep a browser on the page.
    expect(fireEvent.click(screen.getByTestId('link'))).toBe(true);
    expect(card).not.toHaveBeenCalled();
  });

  it('leaves a field its click and its typing', () => {
    const changed = vi.fn();
    const { card } = show(<TextInput testID="field" onChangeText={changed} />);
    expect(fireEvent.click(screen.getByTestId('field'))).toBe(true);
    fireEvent.change(screen.getByTestId('field'), { target: { value: 'sem sal' } });
    expect(changed.mock.calls).toEqual([['sem sal']]);
    expect(card).not.toHaveBeenCalled();
  });

  it('lets the page hear the click in the capture phase', () => {
    const heard = vi.fn();
    show(<Text>Corpo</Text>);
    document.addEventListener('click', heard, true);
    pressWithMouse(screen.getByText('Corpo'));
    document.removeEventListener('click', heard, true);
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it('is no stop of the keyboard for it, and Escape still closes', async () => {
    const { dismiss } = show(<Pressable testID="first"><Text>Um</Text></Pressable>);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('first')));
    expect(screen.getByRole('dialog')).not.toHaveAttribute('tabindex');
    act(() => {
      fireEvent.keyUp(document, { key: 'Escape', code: 'Escape' });
    });
    expect(dismiss).toHaveBeenCalledTimes(1);
  });
});
