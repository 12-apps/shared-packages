import { act, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { describe, expect, it } from 'vitest';

import { pressWithMouse } from '../__tests__/press.native';
import { AlertDialog } from '../components/data-display/AlertDialog/index.native';
import { Sheet } from '../components/data-display/Sheet/index.native';
import { Dialog } from '../components/feedback/Dialog/index.native';
import { Drawer } from '../components/layout/Drawer/index.native';
import { DropdownMenu } from '../components/navigation/DropdownMenu/index.native';

interface OverlayProps {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
}

const OVERLAYS: Array<[string, (props: OverlayProps) => React.JSX.Element]> = [
  ['Dialog', ({ open, onClose, children }) => <Dialog open={open} onClose={onClose}>{children}</Dialog>],
  ['Drawer', ({ open, onClose, children }) => <Drawer open={open} onClose={onClose}>{children}</Drawer>],
  ['Sheet', ({ open, onClose, children }) => <Sheet open={open} onOpenChange={onClose}>{children}</Sheet>],
  ['AlertDialog', ({ open, onClose, children }) => <AlertDialog open={open} onClose={onClose} title="Aviso">{children}</AlertDialog>],
];

function Button({ id, onPress, ref }: { id: string; onPress?: () => void; ref?: React.Ref<View> }): React.JSX.Element {
  return <Pressable ref={ref} role="button" testID={id} onPress={onPress}><Text>{id}</Text></Pressable>;
}

const holdsFocus = async (testID: string): Promise<void> => {
  await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId(testID)));
};

/** A press as a browser does it: the button takes the focus, then does its work. */
async function press(testID: string): Promise<void> {
  const button = await screen.findByTestId(testID);
  act(() => {
    // eslint-disable-next-line test-flakiness/no-focus-check, test-flakiness/await-async-events -- the browser's own synchronous move on a press; what follows is awaited in `holdsFocus`.
    button.focus();
  });
  pressWithMouse(button);
}

const focusNode = (ref: React.RefObject<View | null>): void => {
  // eslint-disable-next-line test-flakiness/no-focus-check, test-flakiness/await-async-events -- synchronous: the caller under test moves the focus itself.
  (ref.current as unknown as HTMLElement | null)?.focus();
};

describe.each(OVERLAYS)('%s (native), where the focus goes as it closes', (_name, Overlay) => {
  /** `at`: which overlay is open. `mounted`: the caller renders one only while it is open. */
  function Screen({ autoFocus = false, menu = false, mounted = false, elsewhere }: {
    autoFocus?: boolean;
    menu?: boolean;
    mounted?: boolean;
    /** The caller sends the focus to a control of its own: as it asks to close, or once it has closed. */
    elsewhere?: 'on close' | 'once closed';
  }): React.JSX.Element {
    const [at, setAt] = React.useState<0 | 1 | 2>(0);
    const other = React.useRef<View>(null);
    const wasAt = React.useRef(at);
    React.useEffect(() => {
      if (elsewhere === 'once closed' && wasAt.current !== 0 && at === 0) focusNode(other);
      wasAt.current = at;
    }, [at, elsewhere]);
    const close = (): void => {
      setAt(0);
      if (elsewhere === 'on close') focusNode(other);
    };
    return (
      <>
        <Button id="other" ref={other} />
        {menu ? (
          <DropdownMenu
            trigger={<Button id="opener" />}
            items={[{ id: 'edit', label: 'Editar', dataTestId: 'edit', onClick: () => setAt(1) }]}
          />
        ) : (
          <Button id="opener" onPress={() => setAt(1)} />
        )}
        {mounted && at !== 1 ? null : (
          <Overlay open={at === 1} onClose={close}>
            {autoFocus ? <TextInput testID="field" autoFocus /> : null}
            <Button id="next" onPress={() => setAt(2)} />
            <Button id="done" onPress={close} />
          </Overlay>
        )}
        {mounted && at !== 2 ? null : (
          <Overlay open={at === 2} onClose={close}><Button id="done" onPress={close} /></Overlay>
        )}
      </>
    );
  }

  it.each([false, true])('gives it back to its opener (rendered only while open: %s)', async (mounted) => {
    render(<Screen mounted={mounted} />);
    await press('opener');
    await press('done');
    await holdsFocus('opener');
  });

  it.each([false, true])('gives it back past a field with autoFocus (rendered only while open: %s)', async (mounted) => {
    render(<Screen autoFocus mounted={mounted} />);
    await press('opener');
    await screen.findByTestId('field');
    await press('done');
    await holdsFocus('opener');
  });

  it('gives it to what opened the first of two, once the second has closed', async () => {
    render(<Screen />);
    await press('opener');
    await press('next');
    await waitFor(() => expect(screen.queryByTestId('next')).toBeNull());
    await press('done');
    await holdsFocus('opener');
  });

  it.each([
    [false, false], [false, true], [true, false], [true, true],
  ])('gives it to the trigger of the menu it was opened from (rendered only while open: %s, autoFocus: %s)', async (mounted, autoFocus) => {
    render(<Screen menu mounted={mounted} autoFocus={autoFocus} />);
    await press('opener');
    await press('edit');
    await waitFor(() => expect(screen.queryByTestId('edit')).toBeNull());
    await press('done');
    await holdsFocus('opener');
  });

  it.each([
    ['on close', false], ['on close', true], ['once closed', false], ['once closed', true],
  ] as const)('keeps where the caller sent it %s (rendered only while open: %s)', async (elsewhere, mounted) => {
    render(<Screen elsewhere={elsewhere} mounted={mounted} />);
    await press('opener');
    await press('done');
    await waitFor(() => expect(screen.queryByTestId('done')).toBeNull());
    await holdsFocus('other');
  });
});

describe('an overlay (native) that closes under another', () => {
  it('leaves the focus in the one still open, which gives it to what opened the first', async () => {
    function Two(): React.JSX.Element {
      const [first, setFirst] = React.useState(false);
      const [second, setSecond] = React.useState(false);
      return (
        <>
          <Button id="opener" onPress={() => setFirst(true)} />
          <Dialog open={first} onClose={() => setFirst(false)}><Button id="next" onPress={() => setSecond(true)} /></Dialog>
          <Drawer open={second} onClose={() => setSecond(false)} dataTestId="second">
            <Button id="under" onPress={() => setFirst(false)} />
            <Button id="done" onPress={() => setSecond(false)} />
          </Drawer>
        </>
      );
    }
    render(<React.StrictMode><Two /></React.StrictMode>);
    await press('opener');
    await press('next');
    await press('under');
    await waitFor(() => expect(screen.queryByTestId('next')).toBeNull());
    await waitFor(() => expect(screen.getByTestId('second')).toContainElement(document.activeElement as HTMLElement));
    await press('done');
    await holdsFocus('opener');
  });
});

describe('an overlay (native) opened from a menu', () => {
  it('keeps the focus in its own field, which the menu never takes back', async () => {
    function Rename(): React.JSX.Element {
      const [open, setOpen] = React.useState(false);
      return (
        <>
          <DropdownMenu
            trigger={<Button id="opener" />}
            items={[{ id: 'edit', label: 'Editar', dataTestId: 'edit', onClick: () => setOpen(true) }]}
          />
          <Dialog open={open} onClose={() => setOpen(false)}><TextInput testID="field" autoFocus /><Button id="done" /></Dialog>
        </>
      );
    }
    render(<Rename />);
    await press('opener');
    await press('edit');
    await waitFor(() => expect(screen.queryByTestId('edit')).toBeNull());
    // Longer than the tick a menu used to take the focus back in.
    await act(() => new Promise((resolve) => { setTimeout(resolve, 20); }));
    await holdsFocus('field');
  });
});
