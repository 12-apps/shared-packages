import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import type { View } from 'react-native';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { Popover } from './Popover.native';
import { Dialog, DialogActions, DialogContent } from '../../feedback/Dialog/index.native';
import { ModalStackProvider, StackedModal } from '../../feedback/StackedModal/index.native';
import { ToastContainer, ToastProvider, useToast } from '../../feedback/Toast/index.native';
import { UsableModal } from '../../feedback/UsableModal/UsableModal.native';
import { Autocomplete } from '../../form/Autocomplete/Autocomplete.native';
import { Button } from '../../form/Button/Button.native';
import { Box } from '../../layout/Box/Box.native';
import { Card } from '../../layout/Card/Card.native';
import { Drawer, DrawerContent } from '../../layout/Drawer/index.native';
import { Text } from '../../typography/Text/Text.native';
import { Sheet } from '../Sheet/Sheet.native';

/** The native popover inside something else: a notice in each modal, and a modal popover in a card that is pressed. */
const meta: Meta<typeof Popover> = {
  title: 'Overlays/Popover/Native Inside',
  component: Popover,
  parameters: { layout: 'fullscreen' },
  tags: ['test', 'component:Popover'],
};

export default meta;
type Story = StoryObj;

const LONG =
  'O estoque deste produto acabou enquanto o pedido era montado. Confira com a cozinha antes de confirmar a quantidade com o cliente.';
const UNDER = { vertical: 'bottom', horizontal: 'left' } as const;
const EDGE_GAP = 16;
const noop = (): void => undefined;

/** The last thing in a modal's body: a counter whose notice hangs past the end of that body. */
function Quantity(): React.JSX.Element {
  const anchor = React.useRef<View>(null);
  const [count, setCount] = React.useState(1);
  return (
    <Box gap={2} align="start">
      <Text>Quantidade do item no pedido.</Text>
      <Box ref={anchor}>
        <Button onClick={() => setCount((now) => now + 1)}>{`Adicionar (${count})`}</Button>
      </Box>
      <Popover
        nonModal
        open={count >= 2}
        anchorEl={anchor.current}
        anchorOrigin={UNDER}
        variant="bare"
        maxWidth={260}
        paperStyle={{ marginTop: 8 }}
      >
        <Box bg="paper" bordered borderColor="warning" radius="lg" p={2}><Text>{LONG}</Text></Box>
      </Popover>
    </Box>
  );
}

const CLIPS = new Set(['hidden', 'clip', 'auto', 'scroll']);

/** The part of the element that nothing around it cuts off, as a share of its height. */
function shownShare(element: HTMLElement): number {
  const box = element.getBoundingClientRect();
  let { top, bottom } = box;
  for (let around = element.parentElement; around !== null; around = around.parentElement) {
    if (!CLIPS.has(getComputedStyle(around).overflowY)) continue;
    const edge = around.getBoundingClientRect();
    top = Math.max(top, edge.top);
    bottom = Math.min(bottom, edge.bottom);
  }
  return Math.max(0, bottom - top) / box.height;
}

/** The notice opens whole and beside its button, in the modal's own window. */
const opensWhole = async (): Promise<void> => {
  const body = within(document.body);
  const add = await body.findByRole('button', { name: /Adicionar/ });
  await userEvent.click(add);
  const notice = await body.findByTestId('popover-content');
  await waitFor(() => expect(getComputedStyle(notice).opacity).toBe('1'));
  const paper = body.getByTestId('popover-content-paper');
  await waitFor(() => {
    const beside = Math.max(add.getBoundingClientRect().left, EDGE_GAP);
    expect(Math.abs(paper.getBoundingClientRect().left - beside)).toBeLessThanOrEqual(1);
    expect(shownShare(paper)).toBe(1);
  });
  await expect(body.getAllByRole('dialog').some((dialog) => dialog.contains(paper))).toBe(true);
};

export const NoticeInDialog: Story = {
  render: () => (
    <Dialog open title="Editar item" onClose={noop} closeLabel="Fechar">
      <DialogContent><Quantity /></DialogContent>
      <DialogActions><Button>Salvar</Button></DialogActions>
    </Dialog>
  ),
  play: opensWhole,
};

export const NoticeInSheet: Story = {
  render: () => (
    <Sheet open title="Editar item" closeLabel="Fechar" footer={<Button>Salvar</Button>}><Quantity /></Sheet>
  ),
  play: opensWhole,
};

export const NoticeInUsableModal: Story = {
  render: () => (
    <UsableModal open title="Editar item" onClose={noop} closeLabel="Fechar" backLabel="Voltar" footer={<Button>Salvar</Button>}>
      <Quantity />
    </UsableModal>
  ),
  play: opensWhole,
};

export const NoticeInStackedModal: Story = {
  render: () => (
    <ModalStackProvider>
      <StackedModal open navigationTitle="Editar item" onClose={noop} closeLabel="Fechar" backLabel="Voltar" actions={<Button>Salvar</Button>}>
        <Quantity />
      </StackedModal>
    </ModalStackProvider>
  ),
  play: opensWhole,
};

/** More on each side of the counter than the tallest window shows, so its modal's body scrolls it out of view both ways. */
const LINES = 40;
function LongForm(): React.JSX.Element {
  const lines = (from: number) => Array.from({ length: LINES }, (_, index) => <Text key={index}>{`Observação ${from + index}`}</Text>);
  return <Box gap={2}>{lines(1)}<Quantity />{lines(LINES + 1)}</Box>;
}

/** The notice leaves with its button, up and down, and comes back with it. */
const leavesWithItsButton: Story['play'] = async () => {
  await opensWhole();
  const body = within(document.body);
  const add = body.getByRole('button', { name: /Adicionar/ });
  const opacity = (): string => getComputedStyle(body.getByTestId('popover-content')).opacity;
  for (const away of [body.getByText(`Observação ${2 * LINES}`), body.getByText('Observação 1')]) {
    away.scrollIntoView({ block: 'nearest' });
    await waitFor(() => expect(opacity()).toBe('0'));
    add.scrollIntoView({ block: 'center' });
    await waitFor(() => expect(opacity()).toBe('1'));
  }
};

export const NoticeInAScrolledDialog: Story = {
  render: () => (
    <Dialog open title="Editar item" onClose={noop} closeLabel="Fechar">
      <DialogContent><LongForm /></DialogContent>
      <DialogActions><Button>Salvar</Button></DialogActions>
    </Dialog>
  ),
  play: leavesWithItsButton,
};

export const NoticeInAScrolledUsableModal: Story = {
  render: () => (
    <UsableModal open title="Editar item" onClose={noop} closeLabel="Fechar" backLabel="Voltar" footer={<Button>Salvar</Button>}>
      <LongForm />
    </UsableModal>
  ),
  play: leavesWithItsButton,
};

const PRODUCTS = ['Abacate', 'Abacaxi', 'Acerola', 'Banana', 'Batata', 'Caju'];

/** A product to look for, right over a button whose notice is open: the list drops over the notice. */
function ProductForm(): React.JSX.Element {
  const [anchor, setAnchor] = React.useState<View | null>(null);
  const [product, setProduct] = React.useState('');
  return (
    <Box gap={1}>
      <Autocomplete
        copy={{ loading: 'Buscando', noResults: 'Nenhum produto', placeholder: 'Digite um produto' }}
        inputAriaLabel="Produto"
        suggestions={PRODUCTS.map((label) => ({ id: label, label }))}
        value={product}
        onChange={setProduct}
      />
      <Box ref={setAnchor} align="start"><Button size="sm">Conferir estoque</Button></Box>
      <Popover nonModal open anchorEl={anchor} anchorOrigin={UNDER} variant="bare" maxWidth={260} paperStyle={{ marginTop: 8 }}>
        <Box bg="paper" bordered borderColor="warning" radius="lg" p={2}><Text>{LONG}</Text></Box>
      </Popover>
    </Box>
  );
}

/** Every option of a list that opens over the notice can be read: none is behind it. */
export const ListOverANotice: Story = {
  render: () => (
    <Dialog open title="Editar item" onClose={noop} closeLabel="Fechar">
      <DialogContent><ProductForm /></DialogContent>
      <DialogActions><Button>Salvar</Button></DialogActions>
    </Dialog>
  ),
  play: async () => {
    const body = within(document.body);
    const paper = await body.findByTestId('popover-content-paper');
    await waitFor(() => expect(getComputedStyle(body.getByTestId('popover-content')).opacity).toBe('1'));
    await userEvent.type(await body.findByRole('combobox', { name: 'Produto' }), 'a');
    const options = await body.findAllByRole('option');
    // A press goes through the notice, so for this look it is made to stop one.
    paper.style.pointerEvents = 'auto';
    await waitFor(() => {
      const covered = options.filter((option) => {
        const { left, top, height } = option.getBoundingClientRect();
        return paper.contains(document.elementFromPoint(left + 24, top + height / 2));
      });
      expect(covered).toHaveLength(0);
      expect(options.at(-1)?.getBoundingClientRect().bottom).toBeGreaterThan(paper.getBoundingClientRect().top);
    });
    paper.style.pointerEvents = '';
  },
};

const SAVED = ['Item salvo', 'Estoque conferido', 'Cozinha avisada'];

/** Three toasts raised at once, by a button whose notice is open under them. */
function SaveForm(): React.JSX.Element {
  const [anchor, setAnchor] = React.useState<View | null>(null);
  const { addToast } = useToast();
  return (
    <Box gap={2} align="start">
      <Box ref={setAnchor}>
        <Button onClick={() => SAVED.forEach((message) => addToast({ message, variant: 'success', persistent: true, closeLabel: 'Fechar aviso' }))}>
          Salvar
        </Button>
      </Box>
      <Popover nonModal open anchorEl={anchor} anchorOrigin={UNDER} variant="bare" maxWidth={260} paperStyle={{ marginTop: 8 }}>
        <Box bg="paper" bordered borderColor="warning" radius="lg" p={2}><Text>{LONG}</Text></Box>
      </Popover>
    </Box>
  );
}

/** Every toast raised in a modal can be read, at the edge of the window: none is behind the open notice. */
export const ToastsOverANotice: Story = {
  render: () => (
    <Drawer open anchor="left" onClose={noop}>
      <DrawerContent>
        <ToastProvider>
          <SaveForm />
          <ToastContainer position="top-left" />
        </ToastProvider>
      </DrawerContent>
    </Drawer>
  ),
  play: async () => {
    const body = within(document.body);
    const paper = await body.findByTestId('popover-content-paper');
    await waitFor(() => expect(getComputedStyle(body.getByTestId('popover-content')).opacity).toBe('1'));
    await userEvent.click(await body.findByRole('button', { name: 'Salvar' }));
    const toasts = await Promise.all(SAVED.map((message) => body.findByText(message)));
    // A press goes through the notice, so for this look it is made to stop one.
    paper.style.pointerEvents = 'auto';
    await waitFor(() => {
      const notice = paper.getBoundingClientRect();
      const met = toasts.map((toast) => toast.getBoundingClientRect()).filter(({ left, top, bottom }) => left > 0 && left + 8 < notice.right && bottom > notice.top && top < notice.bottom);
      expect(met.length).toBeGreaterThan(0);
      met.forEach(({ left, top, height }) => expect(paper.contains(document.elementFromPoint(left + 8, top + height / 2))).toBe(false));
    });
    paper.style.pointerEvents = '';
  },
};

/** A card that is itself pressed, with a popover written inside it. */
function OrderCard(): React.JSX.Element {
  const anchor = React.useRef<View>(null);
  const [open, setOpen] = React.useState(false);
  const [presses, setPresses] = React.useState(0);
  return (
    <Box p={2}>
      <Card onClick={() => setPresses((now) => now + 1)}>
        <Box p={2} gap={2} align="start">
          <Text>{`Pedido aberto ${presses} vezes`}</Text>
          <Box ref={anchor}><Button size="sm" onClick={() => setOpen(true)}>Detalhes</Button></Box>
          <Popover open={open} anchorEl={anchor.current} anchorOrigin={UNDER} maxWidth={260} aria-label="Detalhes" onClose={() => setOpen(false)}>
            <Box p={2}><Text>{LONG}</Text></Box>
          </Popover>
        </Box>
      </Card>
    </Box>
  );
}

/** A click on the popover's text, or outside it, never presses the card it is written in. */
export const InsideAPressedCard: Story = {
  render: () => <OrderCard />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(document.body);
    await userEvent.click(canvas.getByRole('button', { name: 'Detalhes' }));
    const paper = await body.findByTestId('popover-content-paper');
    const presses = canvas.getByText(/^Pedido aberto/).textContent;
    await userEvent.click(within(paper).getByText(LONG));
    await userEvent.click(body.getByTestId('popover-content-backdrop'));
    await waitFor(() => expect(body.queryByTestId('popover-content-paper')).toBeNull());
    await expect(canvas.getByText(/^Pedido aberto/).textContent).toBe(presses);
    await userEvent.click(canvas.getByRole('button', { name: 'Detalhes' }));
    await body.findByTestId('popover-content-paper');
  },
};
