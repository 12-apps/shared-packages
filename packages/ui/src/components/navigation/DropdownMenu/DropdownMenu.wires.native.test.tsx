/** Where the native `DropdownMenu` is drawn: each option it gives the shared anchor helper, and each layout it is told of. */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DropdownMenu } from './DropdownMenu.native';
import type { DropdownMenuItem } from './DropdownMenu.types.native';
import { measureInWindowLate } from '../../../__tests__/device-host.native';
import { drawnAt, layOut, type LaidOut } from '../../../platform/__tests__/laid-out';
import type { MeasurableNode } from '../../../platform/use-anchored-panel.native';
import { Button } from '../../form/Button/Button.native';
import { Text } from '../../typography/Text/Text.native';
import { Portal, PortalHost } from '../../utility/Portal/index.native';

const WINDOW = { width: 320, height: 500 };
const ROOT = { width: 200, height: 240 };
const SUBMENU = { width: 200, height: 96 };
const items: DropdownMenuItem[] = [
  { id: 'rename', label: 'Rename' },
  { id: 'more', label: 'More options', children: [{ id: 'leaf', label: 'Leaf' }] },
];

let layout: LaidOut;
beforeEach(() => {
  layout = layOut(WINDOW, ROOT);
});
afterEach(() => {
  layout.undo();
  vi.restoreAllMocks();
});

/** Opens the menu from a 40 by 40 trigger at this corner of the window. */
const openAt = async (x: number, y: number, { quiet = false, size = ROOT, minWidth = 180 } = {}): Promise<{ menu: HTMLElement; laid: LaidOut }> => {
  const laid = layOut(WINDOW, size, { quiet });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(x, y, 40, 40));
  render(<DropdownMenu items={items} minWidth={minWidth} trigger={<Button aria-label="More">⋮</Button>} />);
  fireEvent.click(screen.getByRole('button', { name: 'More' }));
  return { menu: await screen.findByRole('menu'), laid };
};
const go = (name: string): void => {
  fireEvent.click(screen.getByRole('menuitem', { name }));
};

describe('DropdownMenu (native), where it is drawn', () => {
  it('is under its trigger from the first frame, before its size is known', async () => {
    const { menu } = await openAt(40, 100, { quiet: true });
    expect(drawnAt(menu)).toMatchObject({ left: 40, top: 140 });
  });

  it('goes above a trigger with no room under it, once its size is known', async () => {
    const { menu } = await openAt(40, 400);
    await waitFor(() => expect(drawnAt(menu)).toMatchObject({ left: 40, bottom: 400 }));
  });

  it('keeps its gap to the right edge of the window', async () => {
    const { menu } = await openAt(270, 100);
    await waitFor(() => expect(drawnAt(menu)).toMatchObject({ right: 312, top: 140 }));
  });

  it.each([
    ['a label', 180],
    ['a minWidth', 400],
  ])('keeps its gap to both edges when %s is wider than the window', async (_name, minWidth) => {
    const { menu } = await openAt(40, 100, { size: { width: 400, height: 240 }, minWidth });
    await waitFor(() => expect(drawnAt(menu)).toMatchObject({ left: 8, right: 312 }));
    expect(Number.parseFloat(getComputedStyle(menu).minWidth)).toBeLessThanOrEqual(304);
  });

  it('measures its trigger only once it is open, and shows nothing until it has', async () => {
    measureInWindowLate();
    const draw = () => <DropdownMenu items={items} trigger={<Button aria-label="More">⋮</Button>} />;
    const { rerender } = render(draw());
    const trigger = screen.getByRole('button', { name: 'More' });
    const measure = vi.spyOn(trigger as HTMLElement & Required<MeasurableNode>, 'measureInWindow');
    rerender(draw());
    expect(measure).not.toHaveBeenCalled();
    fireEvent.click(trigger);
    expect(measure).toHaveBeenCalled();
    expect(screen.queryAllByRole('menu')).toHaveLength(0);
    expect(await screen.findByRole('menu')).toBeTruthy();
  });

  it.each([
    ['above its trigger', 450, { bottom: 450 }],
    ['under its trigger', 100, { top: 140 }],
  ] as const)('stays %s when a submenu opens and goes back, measured or not', async (_name, y, held) => {
    const { menu, laid } = await openAt(40, y);
    await waitFor(() => expect(drawnAt(menu)).toMatchObject(held));
    for (const [press, size] of [['More options', SUBMENU], ['‹ More options', ROOT]] as const) {
      go(press);
      laid.grow(size);
      expect(drawnAt(menu)).toMatchObject(held);
      await laid.settle();
      expect(drawnAt(menu)).toMatchObject(held);
    }
  });
});

describe('DropdownMenu (native), when its trigger goes away while it is open', () => {
  const Spinner = (): React.JSX.Element => <Text>Saving</Text>;
  const button = <Button aria-label="More">⋮</Button>;
  const draw = (trigger: React.ReactNode, open = true) => <DropdownMenu open={open} items={items} trigger={trigger} />;

  it.each([
    ['is null', null, new DOMRect(60, 200, 40, 40)],
    ['is a component that takes no ref', <Spinner key="busy" />, new DOMRect(60, 200, 40, 40)],
    ['is hidden, so it measures as nothing', button, new DOMRect(0, 0, 0, 0)],
  ])('stays where it is when the trigger %s', async (_name, trigger, box) => {
    const laid = layOut(WINDOW, ROOT);
    const boxes = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(60, 200, 40, 40));
    const { rerender } = render(draw(button));
    const menu = await screen.findByRole('menu');
    await waitFor(() => expect(drawnAt(menu)).toMatchObject({ left: 60, top: 240 }));
    boxes.mockReturnValue(box);
    rerender(draw(trigger));
    await laid.settle();
    expect(drawnAt(menu)).toMatchObject({ left: 60, top: 240 });
  });

  it('opens at the corner of the window when it never had a trigger to measure', async () => {
    render(draw(<Spinner />));
    expect(drawnAt(await screen.findByRole('menu'))).toMatchObject({ left: 8, top: 8 });
  });
});

describe('DropdownMenu (native), written in a Portal', () => {
  it('opens under its trigger, over the layer of the host, and closes on an item', async () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(40, 100, 40, 40));
    render(<PortalHost><Portal><DropdownMenu items={items} trigger={<Button aria-label="More">⋮</Button>} /></Portal></PortalHost>);
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    const menu = await screen.findByRole('menu');
    expect(drawnAt(menu)).toMatchObject({ left: 40, top: 140 });
    expect(screen.getByTestId('portal-host-layer').contains(menu)).toBe(false);
    go('Rename');
    await waitFor(() => expect(screen.queryAllByRole('menu')).toHaveLength(0));
  });
});
