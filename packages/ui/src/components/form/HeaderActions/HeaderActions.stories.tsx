import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ComponentProps, JSX } from 'react';
import { fn } from 'storybook/test';

import { HeaderActions } from './HeaderActions';
import AddGlyph from '../../../icons/glyphs/Add';
import DownloadGlyph from '../../../icons/glyphs/FileDownloadOutlined';
import ListGlyph from '../../../icons/glyphs/FormatListBulleted';
import UploadGlyph from '../../../icons/glyphs/UploadFileOutlined';
import { Icon } from '../../../icons/Icon';
import { Stack } from '../../layout/Stack/Stack';

const meta: Meta<typeof HeaderActions> = {
  title: 'Form/HeaderActions',
  component: HeaderActions,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'The page header actions, sized to how many there are: none renders nothing, one renders a button, and n renders the first as a button with the other n−1 folded into a dropdown. Pass the actions in priority order — index 0 is the one that keeps its button.',
      },
    },
  },
  args: { moreLabel: 'Mais ações', collapseBelow: 'md' },
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const CREATE = { id: 'create', text: 'Novo produto', icon: <Icon glyph={AddGlyph} size="sm" />, onClick: fn() };
const EXPORT = { id: 'export', text: 'Exportar planilha', icon: <Icon glyph={DownloadGlyph} size="sm" />, onClick: fn() };
const IMPORT = { id: 'import', text: 'Importar planilha', icon: <Icon glyph={UploadGlyph} size="sm" />, onClick: fn() };
const ORDER = { id: 'order', text: 'Ordenar destaques', icon: <Icon glyph={ListGlyph} size="sm" />, onClick: fn() };

const Row = (props: ComponentProps<typeof HeaderActions>): JSX.Element => (
  <Stack direction="row" align="center" gap={1}>
    <HeaderActions {...props} />
  </Stack>
);

/** Nothing declared, nothing drawn — not an empty box, and not an empty menu. */
export const None: Story = { args: { actions: [] }, render: (args) => <Row {...args} /> };

/** One action needs no menu, so it does not get one. */
export const Single: Story = { args: { actions: [CREATE] }, render: (args) => <Row {...args} /> };

/** Two: the primary keeps its button, the second is already behind the trigger. */
export const Two: Story = { args: { actions: [CREATE, ORDER] }, render: (args) => <Row {...args} /> };

/** The catalog header that motivated this — four buttons became one plus a menu. */
export const Many: Story = {
  args: { actions: [CREATE, ORDER, EXPORT, IMPORT] },
  render: (args) => <Row {...args} />,
};

/** A gated action is declared and dropped, so the array still reads as the page's full intent. */
export const WithGatedAction: Story = {
  args: { actions: [CREATE, { ...ORDER, visible: false }, EXPORT] },
  render: (args) => <Row {...args} />,
};

/** Below `collapseBelow` every button shows its icons alone; the primary keeps its own look. */
export const LongLabels: Story = {
  args: {
    collapseBelow: 'sm',
    moreLabel: 'Mais ações desta página',
    actions: [
      { ...CREATE, text: 'Adicionar um novo produto ao cardápio', variant: 'outlined', color: 'secondary' },
      { ...EXPORT, text: 'Exportar a planilha com todos os produtos e adicionais do cardápio' },
      { ...IMPORT, disabled: true },
    ],
  },
  render: (args) => <Row {...args} />,
};
