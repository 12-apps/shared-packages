import { HeaderActions } from '@12-apps/ui/form/HeaderActions';
import { HeaderButton } from '@12-apps/ui/form/HeaderButton';
import { Icon } from '@12-apps/ui/icons';
import {
  AppHeader,
  AppHeaderDetails,
  AppHeaderIdentity,
  AppHeaderStatus,
} from '@12-apps/ui/navigation/AppHeader';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

const NAME = 'Restaurante e Confeitaria Nossa Senhora da Conceição';

const ROWS = [
  { label: 'Agora', value: 'Aberto até 22h', tone: 'success' as const },
  { label: 'Horário aos domingos e feriados nacionais', value: 'Das 9h às 20h' },
  { label: 'Endereço', value: 'Rua Padre Pedro Pinto, 1200\nVenda Nova' },
];

/** A bar with a long name, a state line and the panel it opens. */
function StoreBar(): React.JSX.Element {
  const [open, setOpen] = React.useState(false);
  const close = (): void => setOpen(false);
  return (
    <>
      <AppHeader
        position="static"
        dataTestId="bar"
        leading={<HeaderButton text="Voltar" icon={<Icon name="ArrowBack" />} variant="text" color="inherit" collapseBelow="md" dataTestId="bar-back" />}
        actions={<HeaderButton text="Novo pedido" icon={<Icon name="Add" />} variant="outlined" dataTestId="bar-new" />}
      >
        <AppHeaderIdentity
          title={NAME}
          seedColor="#6366F1"
          status={<AppHeaderStatus tone="success" items={['Aberto agora', 'Retirada no balcão']} />}
          disclosed={open}
          onDisclose={() => setOpen(true)}
          dataTestId="store"
        />
      </AppHeader>
      <AppHeaderDetails
        open={open}
        onClose={close}
        title={NAME}
        rows={ROWS}
        action={{ label: 'Trocar de loja', onClick: close }}
        dataTestId="store-details"
      />
    </>
  );
}

/** One action that stays a button, and three that share the menu. */
function PageActions(): React.JSX.Element {
  const [chosen, setChosen] = React.useState('nada');
  const act = (id: string, text: string): React.ComponentProps<typeof HeaderActions>['actions'][number] => ({
    id,
    text,
    icon: <Icon name="ArrowBack" />,
    onClick: () => setChosen(text),
  });
  return (
    <>
      <HeaderActions
        moreLabel="Mais ações"
        testIdPrefix="page"
        actions={[
          act('page-edit', 'Editar'),
          act('page-copy', 'Duplicar'),
          act('page-print', 'Imprimir'),
          { id: 'page-hidden', text: 'Excluir', icon: null, visible: false },
        ]}
      />
      <Text testID="page-chosen">{`Escolheu ${chosen}`}</Text>
    </>
  );
}

export function AppHeaderSection(): React.JSX.Element {
  return (
    <Section title="AppHeader" testID="section-app-header">
      <StoreBar />
      <PageActions />
    </Section>
  );
}
