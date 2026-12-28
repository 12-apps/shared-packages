/** The native notice in a modal whose content scrolls: seen while its anchor is, out of sight with it. */
import { render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { ScrollView, View } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Popover } from './index.native';
import { anchorAt, drawnAt, layOut, type LaidOut } from '../../../platform/__tests__/laid-out';
import { Dialog } from '../../feedback/Dialog/index.native';
import { Modal } from '../../feedback/Modal/index.native';
import { ModalStackProvider, StackedModal } from '../../feedback/StackedModal/index.native';
import { UsableModal } from '../../feedback/UsableModal/index.native';
import { Drawer } from '../../layout/Drawer/index.native';
import { Text } from '../../typography/Text/Text.native';
import { TopLayer } from '../../utility/TopLayer/TopLayer.native';
import { AlertDialog } from '../AlertDialog/index.native';
import { Sheet } from '../Sheet/index.native';

const UNDER = { vertical: 'bottom', horizontal: 'left' } as const;
const noop = (): void => undefined;
let layout: LaidOut;
beforeEach(() => {
  layout = layOut({ width: 320, height: 568 }, { width: 200, height: 60 });
});
afterEach(() => {
  layout.undo();
  vi.restoreAllMocks();
});

interface Span {
  top: number;
  height: number;
}

/** Puts a view of the page at a place, as a scroll or the keyboard would. */
function put(view: Element, { top, height }: Span): void {
  vi.spyOn(view, 'getBoundingClientRect').mockReturnValue(new DOMRect(20, top, 100, height));
}

/** The scroll views around the anchor, the innermost first. */
function scrollers(): Element[] {
  const found: Element[] = [];
  for (let view = screen.getByTestId('anchor').parentElement; view; view = view.parentElement) {
    if ('getInnerViewRef' in view) found.push(view);
  }
  return found;
}

const BODY = { top: 100, height: 300 };
const anchorTo = (top: number): void => put(screen.getByTestId('anchor'), { top, height: 20 });
const paper = (): HTMLElement => screen.getByTestId('popover-content-paper');
const opacity = (): string => getComputedStyle(screen.getByTestId('popover-content')).opacity;
const isSeenAt = (top: number): Promise<void> =>
  waitFor(() => {
    expect(drawnAt(paper()).top).toBe(top);
    expect(opacity()).toBe('1');
  });
const isGone = (): Promise<void> => waitFor(() => expect(opacity()).toBe('0'));

/** A button in the content, with its notice under it. */
function Item({ open = true, keepMounted = false }: { open?: boolean; keepMounted?: boolean }): React.JSX.Element {
  const [anchor, setAnchor] = React.useState<View | null>(null);
  return (
    <>
      <View ref={setAnchor} testID="anchor" />
      <Popover nonModal open={open} keepMounted={keepMounted} anchorEl={anchor} anchorOrigin={UNDER}><Text>Aviso</Text></Popover>
    </>
  );
}

/** The item in a Dialog, its body and its anchor in view. */
async function inADialog(children: React.ReactNode = <Item />) {
  const draw = (content: React.ReactNode) => <Dialog open title="Item" onClose={noop}>{content}</Dialog>;
  const { rerender } = render(draw(children));
  scrollers().forEach((view) => put(view, BODY));
  anchorTo(200);
  return (content: React.ReactNode) => rerender(draw(content));
}

type Around = (children: React.ReactNode) => React.JSX.Element;
const footer = <Text>Salvar</Text>;
const MODALS: Array<[string, Around]> = [
  ['a Dialog', (children) => <Dialog open title="Item" onClose={noop}>{children}</Dialog>],
  ['a Modal', (children) => <Modal open onClose={noop}>{children}</Modal>],
  ['a bottom Sheet', (children) => <Sheet open title="Item" position="bottom" footer={footer}>{children}</Sheet>],
  ['a side Sheet', (children) => <Sheet open title="Item" position="right" footer={footer}>{children}</Sheet>],
  ['a Drawer', (children) => <Drawer open onClose={noop}>{children}</Drawer>],
  ['an AlertDialog', (children) => <AlertDialog open title="Item">{children}</AlertDialog>],
  ['a UsableModal as a sheet, with a footer', (children) => (
    <UsableModal open layout="sheet" title="Item" backLabel="Voltar" onClose={noop} footer={footer}>{children}</UsableModal>
  )],
  ['a UsableModal as a stacked panel, with a footer', (children) => (
    <UsableModal open layout="modal" title="Item" backLabel="Voltar" onClose={noop} footer={footer}>{children}</UsableModal>
  )],
  ['a StackedModal', (children) => (
    <ModalStackProvider><StackedModal open navigationTitle="Item" backLabel="Voltar" onClose={noop}>{children}</StackedModal></ModalStackProvider>
  )],
  ['a modal Popover', (children) => <Popover open dataTestId="around" anchorEl={anchorAt(0, 0)}>{children}</Popover>],
];

describe('Popover (native), a notice in a modal that scrolls', () => {
  it.each(MODALS)('goes with its anchor under the title and the foot of %s, and comes back with it', async (_name, around) => {
    render(around(<Item />));
    expect(scrollers().length).toBeGreaterThan(0);
    scrollers().forEach((view) => put(view, BODY));
    anchorTo(200);
    await isSeenAt(220);
    anchorTo(60);
    await isGone();
    anchorTo(300);
    await isSeenAt(320);
    anchorTo(420);
    await isGone();
    anchorTo(200);
    await isSeenAt(220);
  });

  it('is seen, over the edge of the modal too, while any of its anchor is', async () => {
    await inADialog();
    anchorTo(81);
    await isSeenAt(101);
    anchorTo(80);
    await isGone();
    anchorTo(399);
    await isSeenAt(419);
    anchorTo(400);
    await isGone();
  });

  it('goes when a scroller inside the body hides its anchor, and when the body hides that scroller', async () => {
    await inADialog(<ScrollView><Item /></ScrollView>);
    const [inner, body] = scrollers();
    put(inner!, { top: 150, height: 100 });
    await isSeenAt(220);
    anchorTo(260);
    await isGone();
    anchorTo(160);
    await isSeenAt(180);
    put(body!, { top: 200, height: 200 });
    await isGone();
  });

  it('goes when its anchor is past the window, in a body that is longer than it', async () => {
    await inADialog();
    scrollers().forEach((view) => put(view, { top: 100, height: 900 }));
    await isSeenAt(220);
    anchorTo(570);
    await isGone();
  });

  it('goes when the keyboard takes the room its anchor was in, and comes back with that room', async () => {
    await inADialog();
    await isSeenAt(220);
    scrollers().forEach((view) => put(view, { top: 100, height: 90 }));
    await isGone();
    scrollers().forEach((view) => put(view, BODY));
    await isSeenAt(220);
  });

  it('opens again in view, kept mounted, after it was closed out of view', async () => {
    const draw = await inADialog(<Item keepMounted />);
    await isSeenAt(220);
    anchorTo(60);
    await isGone();
    draw(<Item keepMounted open={false} />);
    anchorTo(200);
    draw(<Item keepMounted />);
    await isSeenAt(220);
  });

  it('is never seen when it opens with its anchor out of view', async () => {
    const draw = await inADialog(<Item keepMounted open={false} />);
    anchorTo(60);
    const seen: string[] = [];
    const watch = new MutationObserver(() => seen.push(opacity()));
    watch.observe(screen.getByTestId('popover-content'), { attributes: true, subtree: true });
    draw(<Item keepMounted />);
    await waitFor(() => expect(drawnAt(paper()).top).toBe(80));
    watch.disconnect();
    expect(seen).not.toContain('1');
    expect(opacity()).toBe('0');
  });
});

describe('Popover (native), a notice in a modal that does not scroll its anchor', () => {
  it('stays in the window beside an anchor that is past it, as before', async () => {
    render(<TopLayer open label="Item" onClose={noop}><Item /></TopLayer>);
    expect(scrollers()).toHaveLength(0);
    anchorTo(600);
    await isSeenAt(568 - 60 - 16);
  });
});
