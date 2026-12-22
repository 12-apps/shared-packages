import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import type { View } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

import { Drawer, DrawerContent } from './index.native';
import { pressWithMouse, tap } from '../../../__tests__/press.native';
import { Popover } from '../../data-display/Popover/index.native';
import { Button } from '../../form/Button/index.native';
import { DropdownMenu } from '../../navigation/DropdownMenu/index.native';

/** Anchored layers opened from inside a drawer: each is a `Modal` of its own, over the drawer's. */
function Note(): React.JSX.Element {
  const [anchor, setAnchor] = React.useState<View | null>(null);
  const opener = React.useRef<View>(null);
  return (
    <>
      <Button ref={opener} testID="opener" onClick={() => setAnchor(opener.current)}>Ver aviso</Button>
      <Popover open={anchor !== null} anchorEl={anchor} onClose={() => setAnchor(null)} dataTestId="layer">
        <Button testID="inside">Entendi</Button>
      </Popover>
    </>
  );
}

const Menu = (): React.JSX.Element => (
  <DropdownMenu
    trigger={<Button testID="opener">Mais</Button>}
    items={[{ id: 'a', label: 'Dividir', dataTestId: 'inside' }]}
    dataTestId="layer"
  />
);

const LAYERS = [
  { name: 'Popover', Layer: Note },
  { name: 'DropdownMenu', Layer: Menu },
];

const moveFocusTo = (node: HTMLElement): void => {
  act(() => {
    // eslint-disable-next-line test-flakiness/no-focus-check -- every caller waits for where the traps send it.
    node.focus();
  });
};

const holdsFocus = (testID: string): Promise<void> =>
  waitFor(() => expect(document.activeElement).toBe(screen.getByTestId(testID)));

/** Somewhere in the layer's own dialog; on which of its parts is the layer's to say. */
const layerHoldsFocus = (): Promise<void> =>
  waitFor(() => expect(screen.getByTestId('inside').closest('[role="dialog"]')).toContainElement(document.activeElement as HTMLElement));

const drawerHoldsFocus = (): Promise<void> =>
  waitFor(() => expect(screen.getByTestId('d-paper')).toContainElement(document.activeElement as HTMLElement));

/** A touch as a browser sends it: with the click that follows, unless what was touched cancels it. */
const touch = (target: HTMLElement): void => {
  if (tap(target).clickFollows) fireEvent.click(target);
};

const escape = (): void => {
  fireEvent.keyUp(document, { key: 'Escape', code: 'Escape' });
};

/** The drawer with its layer open, reached from an opener that had the focus. */
async function openLayer(Layer: () => React.JSX.Element): Promise<{ onClose: ReturnType<typeof vi.fn> }> {
  const onClose = vi.fn();
  render(
    <Drawer open onClose={onClose} dataTestId="d">
      <DrawerContent>
        <Button testID="first">Primeiro</Button>
        <Layer />
      </DrawerContent>
    </Drawer>,
  );
  await holdsFocus('first');
  // A browser moves it on a press; jsdom does not.
  moveFocusTo(screen.getByTestId('opener'));
  pressWithMouse(screen.getByTestId('opener'));
  await layerHoldsFocus();
  return { onClose };
}

const layerIsGone = (): Promise<void> => waitFor(() => expect(screen.queryByTestId('inside')).toBeNull());

describe.each(LAYERS)('$name opened inside a Drawer (native)', ({ Layer }) => {
  it('takes Escape first, gives the focus back to the drawer, and leaves the next Escape to the drawer', async () => {
    const { onClose } = await openLayer(Layer);
    escape();
    await layerIsGone();
    await drawerHoldsFocus();
    expect(onClose).not.toHaveBeenCalled();
    escape();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['the mouse', pressWithMouse],
    ['a touch', touch],
  ])('closes alone from a press outside it by %s, and the drawer has the focus again', async (_, press) => {
    const { onClose } = await openLayer(Layer);
    press(screen.getByTestId('layer-backdrop'));
    await layerIsGone();
    await drawerHoldsFocus();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('takes the focus back from the drawer under it', async () => {
    await openLayer(Layer);
    moveFocusTo(screen.getByTestId('opener'));
    await layerHoldsFocus();
  });
});

it('gives the focus back to the button in the Drawer that opened a Popover, not to the first one', async () => {
  await openLayer(Note);
  await holdsFocus('inside');
  escape();
  await layerIsGone();
  await holdsFocus('opener');
});
