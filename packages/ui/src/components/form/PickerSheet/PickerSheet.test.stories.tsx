import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, fireEvent, fn, userEvent, waitFor, within } from 'storybook/test';

import { PickerSheet } from './PickerSheet';
import type { PickerSheetItem } from './PickerSheet.types';

const ITEMS: PickerSheetItem[] = [
  { id: 'drinks', label: 'Bebidas' },
  { id: 'juices', label: 'Sucos', meta: 'Bebidas › Sucos', indent: 1, selected: true },
  { id: 'sodas', label: 'Refrigerantes', meta: 'Bebidas › Refrigerantes', indent: 1, selected: true },
  { id: 'food', label: 'Comidas' },
  { id: 'acai', label: 'Açaí', meta: 'Sobremesas › Açaí', indent: 1 },
];

/** Enough rows to overflow the list, one of them with a name no phone fits on a line. */
const LONG_ITEMS: PickerSheetItem[] = [
  {
    id: 'long',
    label: 'Refeições congeladas artesanais para aquecer em casa, com e sem glúten',
    meta: 'Comidas › Congelados › Refeições congeladas artesanais para aquecer em casa, com e sem glúten',
    selected: true,
  },
  ...Array.from({ length: 24 }, (_, index) => ({ id: `row-${index + 1}`, label: `Categoria ${index + 1}` })),
];

const meta: Meta<typeof PickerSheet> = {
  title: 'Form/PickerSheet/Tests',
  component: PickerSheet,
  parameters: { layout: 'centered' },
  tags: ['test', 'component:PickerSheet'],
  args: {
    open: true,
    onClose: fn(),
    onPick: fn(),
    kicker: 'Produto',
    title: 'Categoria',
    searchPlaceholder: 'Buscar categoria',
    searchLabel: 'Buscar categoria',
    closeLabel: 'Fechar',
    items: ITEMS,
    foot: 'Subcategorias aparecem recuadas sob a categoria pai.',
    dataTestId: 'picker',
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

/** The sheet is a portal: it is found in the page, not in the canvas. */
const page = within(document.body);
const search = (): HTMLElement => page.getByRole('combobox', { name: 'Buscar categoria' });
const rows = (): (string | null)[] => page.getAllByRole('option').map((row) => row.getAttribute('data-testid'));

/** The search waits to be tapped; a query matches with no accent; a pick reports the id and closes nothing. */
export const SearchAndPick: Story = {
  play: async ({ args }) => {
    await waitFor(() => expect(page.getByRole('dialog', { name: 'Categoria' })).toBeVisible());
    // eslint-disable-next-line test-flakiness/no-focus-check -- the subject is the focus the open leaves alone
    await expect(search()).not.toHaveFocus();
    await userEvent.type(search(), 'acai');
    await waitFor(() => expect(rows()).toEqual(['picker-item-acai']));
    await userEvent.click(page.getByTestId('picker-item-acai'));
    await expect(args.onPick).toHaveBeenCalledTimes(1);
    await expect(args.onPick).toHaveBeenCalledWith('acai');
    await expect(args.onClose).not.toHaveBeenCalled();
    await expect(page.getByRole('dialog', { name: 'Categoria' })).toBeInTheDocument();
  },
};

/** The arrows walk the rows and Enter picks the one they reached. */
export const KeyboardPick: Story = {
  play: async ({ args }) => {
    await waitFor(() => expect(page.getByRole('dialog', { name: 'Categoria' })).toBeVisible());
    await userEvent.click(search());
    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    await waitFor(() =>
      expect(search()).toHaveAttribute('aria-activedescendant', page.getByTestId('picker-item-juices').id),
    );
    await userEvent.keyboard('{Enter}');
    await expect(args.onPick).toHaveBeenCalledTimes(1);
    await expect(args.onPick).toHaveBeenCalledWith('juices');
  },
};

/** A query that names nothing offers to create it, and Enter does. */
export const CreateFromQuery: Story = {
  args: {
    createLabel: (query) => `Criar categoria "${query}"`,
    createMeta: () => 'Abre o cadastro rápido',
    onCreate: fn(),
  },
  play: async ({ args }) => {
    await waitFor(() => expect(page.getByRole('dialog', { name: 'Categoria' })).toBeVisible());
    await userEvent.type(search(), 'Vinhos');
    await waitFor(() => expect(page.getByTestId('picker-create')).toHaveTextContent('Criar categoria "Vinhos"'));
    await userEvent.keyboard('{Enter}');
    await expect(args.onCreate).toHaveBeenCalledTimes(1);
    await expect(args.onCreate).toHaveBeenCalledWith('Vinhos');
  },
};

/** Nothing matches and nothing can be created: the caller's words, and no list. */
export const NothingFound: Story = {
  args: { emptyText: (query) => `Nenhuma categoria para "${query}"` },
  play: async () => {
    await waitFor(() => expect(page.getByRole('dialog', { name: 'Categoria' })).toBeVisible());
    await userEvent.type(search(), 'zzz');
    await waitFor(() => expect(page.getByRole('status')).toHaveTextContent('Nenhuma categoria para "zzz"'));
    await waitFor(() => expect(page.queryByRole('listbox')).not.toBeInTheDocument());
    await expect(search()).toHaveAttribute('aria-expanded', 'false');
  },
};

/** A long list scrolls inside the sheet: the search and the foot stay in the window. */
export const LongList: Story = {
  args: { items: LONG_ITEMS },
  play: async () => {
    await waitFor(() => expect(page.getByRole('dialog', { name: 'Categoria' })).toBeVisible());
    const list = page.getByRole('listbox');
    // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is scrolling itself: 25 rows outgrow the capped sheet
    await expect(list.scrollHeight).toBeGreaterThan(list.clientHeight);
    // The surface moves in on the web: read it once it has stopped.
    await waitFor(() =>
      // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is staying inside whatever window there is
      expect(page.getByTestId('picker-foot').getBoundingClientRect().bottom).toBeLessThanOrEqual(window.innerHeight),
    );
  },
};

/** The cursor is on `testId`, whole inside the list. */
async function cursorOn(testId: string): Promise<void> {
  const row = page.getByTestId(testId);
  await waitFor(() => expect(search()).toHaveAttribute('aria-activedescendant', row.id));
  await waitFor(() => {
    const list = page.getByRole('listbox').getBoundingClientRect();
    const { top, bottom } = row.getBoundingClientRect();
    // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is staying inside whatever list there is
    expect(top).toBeGreaterThanOrEqual(list.top - 1);
    // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is staying inside whatever list there is
    expect(bottom).toBeLessThanOrEqual(list.bottom + 1);
  });
}

async function arrowUpTo(testId: string): Promise<void> {
  await userEvent.keyboard('{ArrowUp}');
  await cursorOn(testId);
}

async function arrowDownTo(testId: string): Promise<void> {
  await userEvent.keyboard('{ArrowDown}');
  await cursorOn(testId);
}

/** A search moves the rows it keeps: the cursor stays inside the list on its way up and round again. */
export const CursorStaysInView: Story = {
  args: { items: LONG_ITEMS },
  play: async () => {
    await waitFor(() => expect(page.getByRole('dialog', { name: 'Categoria' })).toBeVisible());
    await userEvent.type(search(), '1');
    await waitFor(() => expect(rows()).toHaveLength(12));
    const upwards = [...rows()].reverse().map(String);
    for (const testId of [...upwards, ...upwards.slice(0, 1)]) await arrowUpTo(testId);
    // A search that matches nothing takes the list away; the next one starts at its top.
    await userEvent.type(search(), 'z');
    await waitFor(() => expect(page.queryAllByRole('listbox')).toHaveLength(0));
    await userEvent.clear(search());
    await waitFor(() => expect(rows()).toHaveLength(25));
    await arrowUpTo('picker-item-row-24');
    // Two keys at once, from the end: round to the first row, and a query that puts another in its place.
    await fireEvent.keyDown(search(), { key: 'ArrowDown' });
    await fireEvent.change(search(), { target: { value: '1' } });
    await waitFor(() => expect(rows()).toHaveLength(12));
    await cursorOn('picker-item-row-1');
  },
};

/** On a page zoomed by CSS a box on the screen and the list's scroll count in different pixels: the cursor stays in. */
export const CursorOnAZoomedPage: Story = {
  args: { items: LONG_ITEMS.slice(1) },
  play: async () => {
    const root = document.documentElement;
    const { zoom } = root.style;
    root.style.zoom = '2';
    try {
      await waitFor(() => expect(search()).toBeVisible());
      await userEvent.click(search());
      for (const testId of rows().map(String)) await arrowDownTo(testId);
    } finally {
      root.style.zoom = zoom;
    }
  },
};

function Reopening(): React.JSX.Element {
  const [open, setOpen] = useState(true);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Abrir
      </button>
      <PickerSheet
        open={open}
        onClose={() => setOpen(false)}
        onPick={fn()}
        title="Categoria"
        searchPlaceholder="Buscar categoria"
        searchLabel="Buscar categoria"
        closeLabel="Fechar"
        items={ITEMS}
        dataTestId="picker"
      />
    </>
  );
}

/** Escape closes it, and it opens again with an empty query. */
export const EscapeAndReopen: Story = {
  render: () => <Reopening />,
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(page.getByRole('dialog', { name: 'Categoria' })).toBeVisible());
    await userEvent.type(search(), 'suc');
    await waitFor(() => expect(rows()).toEqual(['picker-item-juices']));
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(page.queryByRole('dialog')).not.toBeInTheDocument());
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Abrir' }));
    await waitFor(() => expect(search()).toHaveValue(''));
    await expect(rows()).toHaveLength(ITEMS.length);
  },
};
