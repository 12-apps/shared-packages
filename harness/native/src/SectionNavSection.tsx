import { Icon } from '@12-apps/ui/icons';
import { Box } from '@12-apps/ui/layout/Box';
import { SectionNav, sectionNavBarInset, type SectionNavDestination } from '@12-apps/ui/navigation/SectionNav';
import { PT_BR_SECTION_NAV_COPY } from '@12-apps/ui/pt-BR';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

const glyph = <Icon name="Add" />;

/** The host's half: a bar of verbs that writes down the last one it was asked for, and a bar with a count on its last slot. */
export function SectionNavSection(): React.JSX.Element {
  const [asked, setAsked] = React.useState('-');
  const slot = (id: string, label: string, more: Partial<SectionNavDestination> = {}): SectionNavDestination => ({
    id,
    label,
    icon: glyph,
    onSelect: () => setAsked(id),
    ...more,
  });
  return (
    <Section title="SectionNav" testID="section-section-nav">
      <Box pt={3}>
        <SectionNav
          layout="bar"
          label="Ações da comanda"
          copy={PT_BR_SECTION_NAV_COPY}
          dataTestId="verbs"
          destinations={[
            slot('split', 'Dividir por pessoa', { dimmed: true }),
            slot('equal', 'Partes iguais', { active: true, badge: 120 }),
            slot('print', 'Imprimir', { loading: true }),
            slot('more', 'Mais opções', { quietBadge: 3 }),
          ]}
          primary={{ label: 'Receber tudo', icon: glyph, onSelect: () => setAsked('pay') }}
        />
      </Box>
      <Box pt={3}>
        <SectionNav
          layout="bar"
          label="Turno"
          copy={PT_BR_SECTION_NAV_COPY}
          dataTestId="places"
          destinations={[
            slot('tables', 'Mesas e comandas', { active: true }),
            slot('reservations', 'Reservas de hoje'),
            slot('service', 'Atendimentos', { dimmed: true }),
            slot('close', 'Fechamento', { badge: 120 }),
          ]}
          primary={{ label: 'Adicionar itens', icon: glyph, onSelect: () => setAsked('add') }}
        />
      </Box>
      <Text testID="section-nav-asked">{asked}</Text>
      <Text testID="section-nav-inset">{String(sectionNavBarInset(undefined, { bottomInset: 0 }))}</Text>
    </Section>
  );
}
