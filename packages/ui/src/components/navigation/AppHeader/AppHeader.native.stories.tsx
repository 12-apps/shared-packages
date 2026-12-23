import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { AppHeader, AppHeaderDetails, AppHeaderIdentity, AppHeaderStatus } from './index.native';

/** What the shared stories cannot ask of both renderers: the native panels, and the focus in them. */
const meta: Meta = {
  title: 'Navigation/AppHeader/Native',
  parameters: { layout: 'fullscreen' },
};
export default meta;
type Story = StoryObj<typeof meta>;

function Store({ presentation }: { presentation: 'sheet' | 'dialog' }): React.JSX.Element {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <AppHeader>
        <AppHeaderIdentity
          title="Restaurante e Confeitaria Nossa Senhora da Conceição"
          seedColor="#6366F1"
          status={<AppHeaderStatus tone="success" items={['Aberto agora', 'Retirada no balcão']} />}
          disclosed={open}
          onDisclose={() => setOpen(true)}
        />
      </AppHeader>
      <AppHeaderDetails
        open={open}
        onClose={() => setOpen(false)}
        title="Restaurante e Confeitaria Nossa Senhora da Conceição"
        subtitle="Cozinha de autor"
        rows={[
          { label: 'Agora', value: 'Aberto até 22h', tone: 'success' },
          { label: 'Horário aos domingos e feriados nacionais', value: 'Das 9h às 20h' },
          { label: 'Endereço', value: 'Rua Padre Pedro Pinto, 1200\nVenda Nova' },
        ]}
        action={{ label: 'Trocar de loja', onClick: () => setOpen(false) }}
        presentation={presentation}
      />
    </>
  );
}

async function opensAndCloses(canvasElement: HTMLElement, row: string): Promise<void> {
  const disclosure = within(canvasElement).getByTestId('app-header-identity');
  await userEvent.click(disclosure);
  const panel = await within(document.body).findByRole('dialog');
  await expect(await within(panel).findByText('Aberto até 22h')).toBeInTheDocument();
  await expect(within(panel).getAllByTestId(row)).toHaveLength(3);
  await waitFor(() => expect(panel.contains(document.activeElement)).toBe(true));
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull());
  await expect(disclosure).toHaveAttribute('aria-expanded', 'false');
}

export const SheetFromTheBar: Story = {
  render: () => <Store presentation="sheet" />,
  play: ({ canvasElement }) => opensAndCloses(canvasElement, 'app-header-details-row'),
};

export const DialogFromTheBar: Story = {
  render: () => <Store presentation="dialog" />,
  play: ({ canvasElement }) => opensAndCloses(canvasElement, 'app-header-details-row'),
};
