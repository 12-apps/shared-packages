import { BodyHeading, CardActionsProvider, DetailColumns, Fact, Ledger, TagList, useCardActions } from '@12-apps/ui/data-display/CardKit';
import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import * as React from 'react';

import { Section } from './Section';

/** Raises one failure through the kit's context, as a kind menu does. */
function Failing(): React.JSX.Element {
  const { notifyError } = useCardActions();
  return (
    <Button dataTestId='card-kit-fail' onClick={() => notifyError('O desconto está em uso por 3 combos ativos.')}>
      Excluir
    </Button>
  );
}

/** An expanded list-card body, and the shared error alert a failing action raises. */
export function CardKitSection(): React.JSX.Element {
  return (
    <Section title='CardKit' testID='section-card-kit'>
      <CardActionsProvider tenantSlug='cinema-centro' onRefresh={() => {}} errorTitle='Não deu para concluir' errorDismissLabel='Fechar o aviso'>
        <Box gap={1} testID='card-kit-body'>
          <DetailColumns
            left={
              <Box gap={0.5}>
                <BodyHeading>Detalhes do desconto</BodyHeading>
                <Fact label='Código' value='PIPOCA-10' />
                <Fact label='Vale para' value='Todas as sessões de sexta-feira, sábado e domingo à noite' />
                <TagList items={['descontos:ler', 'descontos:editar']} empty='Nenhuma permissão' />
                <TagList items={[]} empty='Nenhuma loja vinculada ainda' />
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
          <Failing />
        </Box>
      </CardActionsProvider>
    </Section>
  );
}
