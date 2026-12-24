/** The native `Popover` inside something else: a notice in each modal of the library, and a paper in a `Pressable`. */
import { render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { Pressable } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Popover } from './index.native';
import { pressWithMouse } from '../../../__tests__/press.native';
import { anchorAt, drawnAt, layOut, type LaidOut } from '../../../platform/__tests__/laid-out';
import { Dialog } from '../../feedback/Dialog/index.native';
import { Modal } from '../../feedback/Modal/index.native';
import { ModalStackProvider, StackedModal } from '../../feedback/StackedModal/index.native';
import { UsableModal } from '../../feedback/UsableModal/index.native';
import { Drawer } from '../../layout/Drawer/index.native';
import { Text } from '../../typography/Text/Text.native';
import { Portal, PortalHost } from '../../utility/Portal/index.native';
import { TopLayer } from '../../utility/TopLayer/TopLayer.native';
import { Sheet } from '../Sheet/index.native';

const UNDER = { vertical: 'bottom', horizontal: 'left' } as const;
const noop = (): void => undefined;
let layout: LaidOut;
beforeEach(() => {
  layout = layOut({ width: 320, height: 568 }, { width: 200, height: 100 });
});
afterEach(() => {
  layout.undo();
  vi.restoreAllMocks();
});

const notice = (): HTMLElement => screen.getByTestId('popover-content');
const paper = (): HTMLElement => screen.getByTestId('popover-content-paper');
const layers = (): HTMLElement[] => screen.queryAllByTestId('portal-host-layer');
const inALayer = (element: HTMLElement): boolean => layers().some((layer) => layer.contains(element));

const Aviso = ({ anchorEl, open = true, ...rest }: { anchorEl: ReturnType<typeof anchorAt>; open?: boolean; keepMounted?: boolean; dataTestId?: string }) => (
  <Popover nonModal open={open} anchorEl={anchorEl} anchorOrigin={UNDER} {...rest}><Text>Aviso</Text></Popover>
);

/** An open notice that follows its anchor, beside the one under test: once it has asked again, so would that one have. */
const Follower = ({ anchorEl }: { anchorEl: ReturnType<typeof anchorAt> }) => <Aviso anchorEl={anchorEl} dataTestId="follower" />;
const asksAgain = (anchorEl: ReturnType<typeof anchorAt>): Promise<void> => {
  const asked = anchorEl.measureInWindow.mock.calls.length;
  return waitFor(() => expect(anchorEl.measureInWindow.mock.calls.length).toBeGreaterThan(asked + 1));
};

type Around = (children: React.ReactNode) => React.JSX.Element;
const MODALS: Array<[string, Around]> = [
  ['a Dialog', (children) => <Dialog open title="Item" onClose={noop}>{children}</Dialog>],
  ['a bottom-sheet Dialog', (children) => <Dialog open variant="bottom-sheet" title="Item" onClose={noop}>{children}</Dialog>],
  ['a Modal', (children) => <Modal open onClose={noop}>{children}</Modal>],
  ['a Sheet', (children) => <Sheet open title="Item">{children}</Sheet>],
  ['a Drawer', (children) => <Drawer open onClose={noop}>{children}</Drawer>],
  ['a UsableModal as a sheet', (children) => (
    <UsableModal open layout="sheet" title="Item" backLabel="Voltar" onClose={noop} footer={<Text>Salvar</Text>}>{children}</UsableModal>
  )],
  ['a UsableModal as a stacked panel', (children) => (
    <UsableModal open layout="modal" title="Item" backLabel="Voltar" onClose={noop} footer={<Text>Salvar</Text>}>{children}</UsableModal>
  )],
  ['a StackedModal', (children) => (
    <ModalStackProvider><StackedModal open navigationTitle="Item" backLabel="Voltar" onClose={noop}>{children}</StackedModal></ModalStackProvider>
  )],
  ['a TopLayer', (children) => <TopLayer open label="Item" onClose={noop}>{children}</TopLayer>],
  ['a modal Popover', (children) => <Popover open dataTestId="around" anchorEl={anchorAt(0, 0)}>{children}</Popover>],
];

describe('Popover (native), a notice in a modal', () => {
  it.each(MODALS)('is drawn in the layer over %s, by its anchor', async (_name, around) => {
    render(around(<Aviso anchorEl={anchorAt(60, 200)} />));
    await waitFor(() => expect(drawnAt(paper())).toMatchObject({ left: 60, top: 220 }));
    await waitFor(() => expect(getComputedStyle(notice()).opacity).toBe('1'));
    expect(inALayer(notice())).toBe(true);
    expect(screen.getAllByText('Aviso')).toHaveLength(1);
  });

  it('is over the modal it is written in, not over the app that opened it', async () => {
    render(<PortalHost><Dialog open title="Item" onClose={noop}><Aviso anchorEl={anchorAt(60, 200)} /></Dialog></PortalHost>);
    await waitFor(() => expect(within(screen.getByRole('dialog')).getByTestId('popover-content')).toBeTruthy());
    expect(layers()).toHaveLength(1);
  });

  it('leaves nothing over the modal once it is closed, unless it is kept mounted', async () => {
    const anchorEl = anchorAt(60, 200);
    const draw = (open: boolean, keepMounted: boolean) => (
      <Dialog open title="Item" onClose={noop}><Aviso open={open} keepMounted={keepMounted} anchorEl={anchorEl} /></Dialog>
    );
    const { rerender } = render(draw(true, false));
    await waitFor(() => expect(inALayer(notice())).toBe(true));
    rerender(draw(false, false));
    expect(layers()).toHaveLength(0);
    rerender(draw(false, true));
    expect(inALayer(notice())).toBe(true);
    expect(getComputedStyle(notice()).opacity).toBe('0');
  });

  it('follows its anchor when the body of the modal scrolls, with no render of the screen', async () => {
    const anchorEl = anchorAt(60, 200);
    render(<Dialog open title="Item" onClose={noop}><Aviso anchorEl={anchorEl} /></Dialog>);
    await waitFor(() => expect(drawnAt(paper())).toMatchObject({ left: 60, top: 220 }));
    anchorEl.measureInWindow.mockImplementation((done) => done(60, 140, 40, 20));
    await waitFor(() => expect(drawnAt(paper())).toMatchObject({ left: 60, top: 160 }));
  });

  it('measures nothing while it is closed', async () => {
    const anchorEl = anchorAt(60, 200);
    const followed = anchorAt(0, 0);
    render(
      <Dialog open title="Item" onClose={noop}>
        <Aviso open={false} keepMounted anchorEl={anchorEl} />
        <Follower anchorEl={followed} />
      </Dialog>,
    );
    await waitFor(() => expect(inALayer(notice())).toBe(true));
    await asksAgain(followed);
    expect(anchorEl.measureInWindow).not.toHaveBeenCalled();
  });

  it.each([
    ['a Dialog', (children: React.ReactNode) => <Dialog open title="Item" onClose={noop}>{children}</Dialog>],
    ['a Popover in a Dialog', (children: React.ReactNode) => (
      <Dialog open title="Item" onClose={noop}>
        <Popover open dataTestId="around" anchorEl={anchorAt(0, 0)}>{children}</Popover>
      </Dialog>
    )],
  ])('stays as it is inside a Portal in %s, as a tooltip does: it opens at its anchor and does not follow it', async (_name, around) => {
    const anchorEl = anchorAt(60, 200);
    const followed = anchorAt(0, 0);
    render(around(<><Portal><Aviso anchorEl={anchorEl} /></Portal><Follower anchorEl={followed} /></>));
    await waitFor(() => expect(drawnAt(paper())).toMatchObject({ left: 60, top: 220 }));
    expect(inALayer(notice())).toBe(true);
    const asked = anchorEl.measureInWindow.mock.calls.length;
    await asksAgain(followed);
    expect(anchorEl.measureInWindow).toHaveBeenCalledTimes(asked);
  });

  it('gives its ref the paper', async () => {
    const ref = React.createRef<React.ComponentRef<typeof Popover>>();
    render(
      <Dialog open title="Item" onClose={noop}>
        <Popover ref={ref} nonModal open anchorEl={anchorAt(60, 200)}><Text>Aviso</Text></Popover>
      </Dialog>,
    );
    await waitFor(() => expect(inALayer(paper())).toBe(true));
    expect(ref.current).toBe(paper());
  });
});

describe('Popover (native), a notice outside a modal', () => {
  it('is drawn where it is written, whatever host the app has', async () => {
    const anchorEl = anchorAt(60, 200);
    render(<PortalHost><Aviso anchorEl={anchorEl} /></PortalHost>);
    await waitFor(() => expect(drawnAt(paper())).toMatchObject({ left: 60, top: 220 }));
    expect(layers()).toHaveLength(0);
  });

  it('is drawn where it is written in a host that the app mounted in a modal', async () => {
    render(<Dialog open title="Item" onClose={noop}><PortalHost><Aviso anchorEl={anchorAt(60, 200)} /></PortalHost></Dialog>);
    await waitFor(() => expect(drawnAt(paper())).toMatchObject({ left: 60, top: 220 }));
    expect(layers()).toHaveLength(0);
  });

  it('leaves the Portal of an app as it is, in a modal and out of one', async () => {
    render(<PortalHost><Portal><Text>Fora</Text></Portal><Portal disablePortal><Text>No lugar</Text></Portal></PortalHost>);
    await waitFor(() => expect(inALayer(screen.getByText('Fora'))).toBe(true));
    expect(inALayer(screen.getByText('No lugar'))).toBe(false);
  });
});

describe('Popover (native), written in a Pressable', () => {
  function Card({ outer, nonModal = false }: { outer: () => void; nonModal?: boolean }): React.JSX.Element {
    const [open, setOpen] = React.useState(true);
    const shared = { open, anchorEl: anchorAt(60, 200) };
    return (
      <Pressable onPress={outer} testID="card">
        {nonModal ? (
          <Popover {...shared} nonModal><Text>Conteúdo</Text></Popover>
        ) : (
          <Popover {...shared} onClose={() => setOpen(false)}><Text>Conteúdo</Text></Popover>
        )}
      </Pressable>
    );
  }

  it.each([
    ['its text', () => screen.getByText('Conteúdo')],
    ['its paper', () => screen.getByTestId('popover-content-paper')],
    ['its backdrop', () => screen.getByTestId('popover-content-backdrop')],
  ])('keeps a click on %s from the Pressable', async (_name, target) => {
    const outer = vi.fn();
    render(<Card outer={outer} />);
    await screen.findByRole('dialog');
    pressWithMouse(target());
    expect(outer).not.toHaveBeenCalled();
    pressWithMouse(screen.getByTestId('card'));
    expect(outer).toHaveBeenCalledTimes(1);
  });

  it('lets a click through a notice, which takes no touch', () => {
    const outer = vi.fn();
    render(<Card outer={outer} nonModal />);
    pressWithMouse(screen.getByText('Conteúdo'));
    expect(outer).toHaveBeenCalledTimes(1);
  });
});
