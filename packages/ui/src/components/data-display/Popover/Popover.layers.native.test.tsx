/** What opens over a native notice in a modal: it is drawn over the notice, whichever of the two opened first. */
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Popover } from './index.native';
import { anchorAt, layOut, type LaidOut } from '../../../platform/__tests__/laid-out';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Dialog } from '../../feedback/Dialog/index.native';
import { SonnerProvider, useSonner } from '../../feedback/Sonner/index.native';
import { ModalStackProvider, StackedModal } from '../../feedback/StackedModal/index.native';
import { ToastContainer, ToastProvider, useToast } from '../../feedback/Toast/index.native';
import { UsableModal } from '../../feedback/UsableModal/index.native';
import { Autocomplete } from '../../form/Autocomplete/index.native';
import { Button } from '../../form/Button/index.native';
import { CreatableSelect } from '../../form/CreatableSelect/index.native';
import { Select } from '../../form/Select/index.native';
import { ContextMenu } from '../../navigation/ContextMenu/index.native';
import { DropdownMenu } from '../../navigation/DropdownMenu/index.native';
import { Drawer } from '../../layout/Drawer/index.native';
import { Text } from '../../typography/Text/Text.native';
import { Portal } from '../../utility/Portal/index.native';
import { AlertDialog } from '../AlertDialog/index.native';
import { Sheet } from '../Sheet/index.native';
import { Tooltip } from '../Tooltip/index.native';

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

const at = anchorAt(20, 100);
const Aviso = ({ open = true, keepMounted = false }: { open?: boolean; keepMounted?: boolean }) => (
  <Popover nonModal open={open} keepMounted={keepMounted} anchorEl={at} anchorOrigin={UNDER} dataTestId="aviso"><Text>Aviso</Text></Popover>
);
const notice = (): HTMLElement => screen.getByTestId('aviso');

function ancestry(element: Element): Element[] {
  const line = [element];
  for (let up = element.parentElement; up; up = up.parentElement) line.unshift(up);
  return line;
}

/**
 * Which of two views is painted last. Every react-native-web view orders its own
 * children, as a device's does, so where the two part ways decides: the higher
 * `zIndex`, else the later one.
 */
function isOver(top: Element, under: Element): boolean {
  const [a, b] = [ancestry(top), ancestry(under)];
  const parting = a.findIndex((view, depth) => view !== b[depth]);
  const [mine, other] = [a[parting] as Element, b[parting] as Element];
  const level = (view: Element): number => Number.parseInt(getComputedStyle(view).zIndex, 10) || 0;
  if (level(mine) !== level(other)) return level(mine) > level(other);
  return (other.compareDocumentPosition(mine) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
}

const FRUITS = ['Abacate', 'Banana'];
const ITEMS = [{ id: 'banana', label: 'Banana' }];

function Product(): React.JSX.Element {
  const [value, setValue] = React.useState('');
  return (
    <Autocomplete
      copy={{ loading: 'Buscando', noResults: 'Nada', placeholder: 'Produto' }}
      suggestions={FRUITS.map((label) => ({ id: label, label }))}
      inputAriaLabel="Produto"
      value={value}
      onChange={setValue}
    />
  );
}

/** A button that opens something of the caller's: a modal popover, or a view in a `Portal`. */
function Opens({ children }: { children: (open: boolean) => React.ReactNode }): React.JSX.Element {
  const [open, setOpen] = React.useState(false);
  return <><Button onClick={() => setOpen(true)}>Abrir</Button>{children(open)}</>;
}

const Raises = (): React.JSX.Element => {
  const { addToast } = useToast();
  return <Button onClick={() => void addToast({ message: 'Banana', persistent: true })}>Avisar</Button>;
};
const Toasts = (): React.JSX.Element => <ToastProvider><Raises /><ToastContainer /></ToastProvider>;
const RaisesSonner = (): React.JSX.Element => {
  const { info } = useSonner();
  return <Button onClick={() => void info('Banana', { persistent: true })}>Avisar</Button>;
};

/** The field of the page, typed in: the focus goes through the prototype, as `Autocomplete`'s own tests send it. */
const typeInTheField = (): void => {
  const field = screen.getByRole('combobox');
  act(() => HTMLElement.prototype.focus.call(field));
  fireEvent.change(field, { target: { value: 'a' } });
};
const press = (name: string) => (): void => void fireEvent.click(screen.getByRole('button', { name }));
/** The word in what opened, whole or cut in pieces by the letters a list marks. */
const banana = async (): Promise<HTMLElement> => {
  const [word] = (await screen.findAllByText((_text, element) => element?.textContent === 'Banana')).slice(-1);
  return word as HTMLElement;
};

interface Layer {
  draw: React.ReactNode;
  open: () => void;
}
const LAYERS: Array<[string, Layer]> = [
  ['the list of an Autocomplete', { draw: <Product />, open: typeInTheField }],
  ['the list of a CreatableSelect', {
    draw: (
      <CreatableSelect
        label="Marca"
        options={FRUITS.map((label) => ({ value: label, label }))}
        value={null}
        onChange={noop}
        createOptionLabel={(input) => `Criar ${input}`}
      />
    ),
    open: typeInTheField,
  }],
  ['the list of a Select', {
    draw: <Select label="Fruta" options={FRUITS.map((label) => ({ value: label, label }))} value="" onChange={noop} />,
    open: () => void fireEvent.click(screen.getByRole('combobox', { name: /Fruta/ })),
  }],
  ['a DropdownMenu', { draw: <DropdownMenu items={ITEMS} trigger={<Button>Mais</Button>} />, open: press('Mais') }],
  ['a ContextMenu', {
    draw: <ContextMenu items={ITEMS}><Text>Linha</Text></ContextMenu>,
    open: () => void fireEvent.contextMenu(screen.getByText('Linha'), { clientX: 30, clientY: 130 }),
  }],
  ['another Popover', {
    draw: <Opens>{(open) => <Popover open={open} anchorEl={at} aria-label="Frutas"><Text>Banana</Text></Popover>}</Opens>,
    open: press('Abrir'),
  }],
  ['a Tooltip', { draw: <Tooltip title="Banana"><Text>Ajuda</Text></Tooltip>, open: () => void fireEvent.click(screen.getByText('Ajuda')) }],
  ['a toast of a ToastContainer', { draw: <Toasts />, open: press('Avisar') }],
  ['a toast of a SonnerProvider', { draw: <SonnerProvider dismissLabel="Fechar"><RaisesSonner /></SonnerProvider>, open: press('Avisar') }],
  ['what a caller puts in a Portal', { draw: <Opens>{(open) => (open ? <Portal><Text>Banana</Text></Portal> : null)}</Opens>, open: press('Abrir') }],
];

type Around = (children: React.ReactNode) => React.JSX.Element;
const inADialog: Around = (children) => <Dialog open title="Item" onClose={noop}>{children}</Dialog>;
const MODALS: Array<[string, Around]> = [
  ['a Sheet', (children) => <Sheet open title="Item">{children}</Sheet>],
  ['a UsableModal', (children) => <UsableModal open title="Item" backLabel="Voltar" onClose={noop}>{children}</UsableModal>],
  ['a Drawer from the right', (children) => <Drawer open anchor="right" onClose={noop}>{children}</Drawer>],
  ['a Drawer from the bottom', (children) => <Drawer open anchor="bottom" onClose={noop}>{children}</Drawer>],
  ['a StackedModal', (children) => (
    <ModalStackProvider><StackedModal open navigationTitle="Item" backLabel="Voltar" onClose={noop}>{children}</StackedModal></ModalStackProvider>
  )],
  ['an AlertDialog', (children) => <AlertDialog open title="Item" onClose={noop}>{children}</AlertDialog>],
];

describe('Popover (native), a layer over a notice in a modal', () => {
  it.each(LAYERS)('draws %s over a notice that was open', async (_name, { draw, open }) => {
    render(inADialog(<>{draw}<Aviso /></>));
    await waitFor(() => expect(getComputedStyle(notice()).opacity).toBe('1'));
    open();
    expect(isOver(await banana(), notice())).toBe(true);
  });

  it.each(LAYERS)('keeps %s over a notice that opens after it', async (_name, { draw, open }) => {
    const { rerender } = render(inADialog(<>{draw}<Aviso open={false} /></>));
    open();
    await banana();
    rerender(inADialog(<>{draw}<Aviso /></>));
    await waitFor(() => expect(getComputedStyle(notice()).opacity).toBe('1'));
    expect(isOver(await banana(), notice())).toBe(true);
  });

  it.each(MODALS)('draws a list over the notice in %s', async (_name, around) => {
    render(around(<><Product /><Aviso /></>));
    typeInTheField();
    const fruit = await banana();
    expect(isOver(fruit, notice())).toBe(true);
  });

  it.each(MODALS)('draws a toast over the notice, and a list over both, in %s', async (_name, around) => {
    render(around(<><Product /><Toasts /><Aviso /></>));
    press('Avisar')();
    const toast = await banana();
    expect(isOver(toast, notice())).toBe(true);
    typeInTheField();
    await waitFor(async () => expect(await banana()).not.toBe(toast));
    expect(isOver(await banana(), toast)).toBe(true);
    expect(isOver(await banana(), notice())).toBe(true);
  });

  it('draws a list over a notice kept mounted and opened again', async () => {
    const page = (open: boolean) => inADialog(<><Product /><Aviso keepMounted open={open} /></>);
    const { rerender } = render(page(true));
    rerender(page(false));
    typeInTheField();
    await banana();
    rerender(page(true));
    expect(isOver(await banana(), notice())).toBe(true);
  });

  it('still draws the notice over the content of the modal', async () => {
    render(inADialog(<><Text>Conteúdo</Text><Aviso /><Button>Salvar</Button></>));
    await waitFor(() => expect(getComputedStyle(notice()).opacity).toBe('1'));
    expect(isOver(notice(), screen.getByText('Conteúdo'))).toBe(true);
    expect(isOver(notice(), screen.getByRole('button', { name: 'Salvar' }))).toBe(true);
  });

  it('leaves the order of a notice outside a modal as it was', () => {
    const { result } = renderHook(() => useUiTheme());
    render(<Aviso />);
    expect(getComputedStyle(notice()).zIndex).toBe(String(result.current.zIndex.tooltip));
  });
});
