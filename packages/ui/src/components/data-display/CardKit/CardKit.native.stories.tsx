import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState, type JSX } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { Button } from '../../form/Button/Button.native';
import { Box } from '../../layout/Box/Box.native';
import { Text } from '../../typography/Text/Text.native';
import { PT_BR_CONFIRM_ACTION_COPY } from '../../../pt-BR';

import { BodyHeading, CardActionsProvider, DetailColumns, Fact, Ledger, TagList, useCardActions, useRemoveConfirm, useRowConfirm } from './index.native';

/**
 * The card kit on native: the expanded-body parts on `Box` and `Text`, the
 * shared error as a bottom `FixedLayer`, and the two confirm hooks drawing the
 * native `ConfirmActionDialog`. The kebab stories of `CardKit.stories.tsx` run
 * here as they are; the ones laid out with MUI are native-skip there and have
 * their native twin below. The copy is pt-BR, all passed in.
 */
const meta: Meta = {
  title: 'Cards/CardKit/Native',
  parameters: { layout: 'fullscreen' },
  tags: ['test', 'component:CardKit'],
};

export default meta;
type Story = StoryObj;

interface DemoRow extends Record<string, unknown> {
  id: string;
  name: string;
}

const FIRST: DemoRow = { id: 'd-1', name: 'Combo pipoca' };
const ROWS: DemoRow[] = [FIRST, { id: 'd-2', name: 'Combo refrigerante grande com borda recheada' }];

const wired = (children: JSX.Element): JSX.Element => (
  <CardActionsProvider tenantSlug="cinema-centro" onRefresh={() => {}} errorTitle="Não deu para concluir" errorDismissLabel="Fechar o aviso">
    {children}
  </CardActionsProvider>
);

export const ExpandedBody: Story = {
  name: 'List-card body parts',
  render: () => (
    <Box p={2}>
      <DetailColumns
        left={
          <Box gap={1}>
            <BodyHeading>Detalhes do desconto</BodyHeading>
            <Fact label="Código" value="PIPOCA-10" />
            <Fact label="Vale para" value="Todas as sessões de sexta-feira, sábado e domingo à noite" />
            <BodyHeading>Permissões</BodyHeading>
            <TagList items={['descontos:ler', 'descontos:editar', 'relatorios:ler']} empty="Nenhuma permissão" />
            <TagList items={[]} empty="Nenhuma loja vinculada ainda" />
          </Box>
        }
        right={
          <Ledger
            lines={[
              { label: 'Preço cheio', value: 'R$ 42,00' },
              { label: 'Desconto', value: '- R$ 4,20', tone: 'info' },
            ]}
            total={{ label: 'Total', value: 'R$ 37,80' }}
          />
        }
      />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('R$ 37,80')).toBeVisible();
    await expect(canvas.getByText('Nenhuma loja vinculada ainda')).toBeVisible();
  },
};

function FailingMenu(): JSX.Element {
  const { notifyError } = useCardActions();
  return (
    <Box p={2}>
      <Button onClick={() => notifyError('O desconto está em uso por 3 combos ativos.')}>Excluir</Button>
    </Box>
  );
}

export const SharedError: Story = {
  name: 'CardActionsProvider · shared error',
  render: () => wired(<FailingMenu />),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Excluir' }));
    await expect(await canvas.findByTestId('card-action-error')).toHaveTextContent('O desconto está em uso');
    await userEvent.click(canvas.getByRole('button', { name: 'Fechar o aviso' }));
    await waitFor(() => expect(canvas.queryByTestId('card-action-error')).toBeNull());
  },
};

function RemoveMenu({ refuse }: { refuse: boolean }): JSX.Element {
  const remove = useRemoveConfirm({
    copy: PT_BR_CONFIRM_ACTION_COPY,
    write: () => Promise.resolve(refuse ? { ok: false, error: 'O desconto está em uso por 3 combos ativos.' } : { ok: true }),
    title: 'Excluir o desconto?',
    entityName: FIRST.name,
    description: 'Ele sai da lista e não volta.',
    confirmText: 'Excluir',
    fallbackError: 'Não deu para excluir.',
    dataTestId: 'story-remove',
  });
  return (
    <Box p={2}>
      <Button onClick={remove.request}>Excluir o desconto</Button>
      {remove.dialog}
    </Box>
  );
}

export const RemoveFromAMenu: Story = {
  name: 'useRemoveConfirm',
  render: () => wired(<RemoveMenu refuse={false} />),
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(body.getByRole('button', { name: 'Excluir o desconto' }));
    await expect(await body.findByTestId('story-remove-description')).toHaveTextContent('Combo pipoca');
  },
};

export const RemoveRefused: Story = {
  name: 'useRemoveConfirm · refused',
  render: () => wired(<RemoveMenu refuse />),
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(body.getByRole('button', { name: 'Excluir o desconto' }));
    await userEvent.click(await body.findByTestId('story-remove-confirm-button'));
    await expect(await body.findByTestId('story-remove-error')).toHaveTextContent('em uso');
    await expect(await body.findByTestId('card-action-error')).toHaveTextContent('em uso');
  },
};

function Selection(): JSX.Element {
  const [written, setWritten] = useState('');
  const confirm = useRowConfirm<DemoRow>({
    write: (rows) => {
      setWritten(rows.map((row) => row.name).join(' · '));
      return Promise.resolve();
    },
    describe: (rows) => ({
      title: rows.length === 1 ? 'Excluir o desconto?' : `Excluir ${rows.length} descontos?`,
      description: 'Eles saem da lista.',
      confirmText: 'Excluir',
    }),
    dataTestId: 'story-rows',
    errorText: 'Não deu para excluir.',
    copy: PT_BR_CONFIRM_ACTION_COPY,
  });
  return (
    <Box p={2} gap={1}>
      <Button onClick={() => confirm.request(ROWS)}>Excluir selecionados</Button>
      <Text dataTestId="story-rows-written">{written}</Text>
      {confirm.dialog}
    </Box>
  );
}

export const ConfirmASelection: Story = {
  name: 'useRowConfirm',
  render: () => <Selection />,
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(body.getByRole('button', { name: 'Excluir selecionados' }));
    await expect(await body.findByText('Excluir 2 descontos?')).toBeVisible();
    await userEvent.click(body.getByTestId('story-rows-confirm-button'));
    await waitFor(() => expect(body.getByTestId('story-rows-written')).toHaveTextContent('Combo pipoca'));
  },
};
