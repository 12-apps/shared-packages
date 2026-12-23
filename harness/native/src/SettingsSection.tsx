import { Input } from '@12-apps/ui/form/Input';
import { SettingCard, SettingGrid, SettingGroup, SettingToggle } from '@12-apps/ui/layout/SettingCard';
import { PT_BR_SETTING_CARD_COPY, PT_BR_SETTING_SWITCH_COPY } from '@12-apps/ui/pt-BR';
import * as React from 'react';

import { Section } from './Section';

const LONG_SUMMARY =
  'Os pedidos feitos depois do horário de fechamento ficam guardados e só entram na fila da cozinha quando a loja abrir de novo, na ordem em que chegaram.';

/** FUT-7846: a settings screen through the PUBLISHED native build. `settings.spec.ts` drives it. */
export function SettingsSection(): React.JSX.Element {
  const [name, setName] = React.useState('Loja Centro');
  const [draft, setDraft] = React.useState(name);
  const [backup, setBackup] = React.useState(false);
  const [daily, setDaily] = React.useState(true);
  return (
    <Section title="Settings" testID="section-settings">
      <SettingGrid testID="settings">
        <SettingCard
          copy={PT_BR_SETTING_CARD_COPY}
          title="Nome da loja"
          summary={name}
          status={{ label: 'Ativo', color: 'success' }}
          learnMore="O nome aparece no recibo e na página da loja."
          onSave={() => {
            if (!draft) throw new Error('Informe o nome da loja.');
            setName(draft);
          }}
          onCancel={() => setDraft(name)}
          testID="store-name"
        >
          <Input label="Nome" value={draft} onChangeText={setDraft} testID="store-name-field" />
        </SettingCard>
        <SettingCard copy={PT_BR_SETTING_CARD_COPY} title="Pedidos fora do horário" summary={LONG_SUMMARY} onSave={() => undefined} testID="after-hours">
          <Input label="Fila" />
        </SettingCard>
        <SettingGroup
          copy={PT_BR_SETTING_SWITCH_COPY}
          title="Cópia de segurança"
          checked={backup}
          onChange={setBackup}
          inactiveHint="Ligue a cópia de segurança para mudar estas opções."
          testID="backup"
        >
          <SettingToggle copy={PT_BR_SETTING_SWITCH_COPY} variant="row" title="Todos os dias" checked={daily} onChange={setDaily} testID="daily" />
        </SettingGroup>
      </SettingGrid>
    </Section>
  );
}
