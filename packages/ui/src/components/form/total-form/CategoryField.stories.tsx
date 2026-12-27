import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import { PT_BR_CATEGORY_SELECT_COPY } from '../../../pt-BR';
import { Box } from '../../layout/Box';
import { Stack } from '../../layout/Stack';
import type { CategorySelectOption } from '../CategorySelect';
import { CategoryField } from './Fields';
import { FormContainer } from './FormContainer';

/** A short tree with one path long enough to be cut at a phone's width. */
const OPTIONS: CategorySelectOption[] = [
  { id: 'beb', name: 'Bebidas' },
  { id: 'beb.refri', name: 'Refrigerantes', parentId: 'beb' },
  { id: 'beb.refri.zero', name: 'Refrigerantes sem açúcar em lata e garrafa', parentId: 'beb.refri' },
  { id: 'lan', name: 'Lanches' },
];

const meta: Meta<typeof CategoryField> = {
  title: 'Form/TotalForm/CategoryField',
  component: CategoryField,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'The form-bound category picker. Its trigger is full width: the label takes the row and is cut with an ellipsis only when the row is too narrow, and only a cut label carries a title (FUT-8700, FUT-9251).',
      },
    },
  },
  tags: ['autodocs', 'component:CategoryField'],
  decorators: [
    (Story) => (
      <Box maxWidth={560}>
        <Story />
      </Box>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** Nothing chosen, a short choice and a long path, one above the other. */
export const FullWidthStates: Story = {
  render: () => (
    <FormContainer initialValues={{ empty: '', short: 'lan', long: 'beb.refri.zero' }} onSubmit={() => undefined} dataTestId="category-field-form">
      <Stack spacing={2}>
        <CategoryField copy={PT_BR_CATEGORY_SELECT_COPY} name="empty" label="Categoria" placeholder="Escolha a categoria" options={OPTIONS} />
        <CategoryField copy={PT_BR_CATEGORY_SELECT_COPY} name="short" label="Categoria" placeholder="Escolha a categoria" options={OPTIONS} />
        <CategoryField copy={PT_BR_CATEGORY_SELECT_COPY} name="long" label="Categoria" placeholder="Escolha a categoria" options={OPTIONS} />
      </Stack>
    </FormContainer>
  ),
};
