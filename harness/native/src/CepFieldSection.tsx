import { Button } from '@12-apps/ui/form/Button';
import { CepField, type CepAddress } from '@12-apps/ui/form/CepField';
import { PT_BR_CEP_FIELD_COPY } from '@12-apps/ui/pt-BR';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

const PAULISTA: CepAddress = {
  cep: '01310100',
  street: 'Avenida Paulista',
  neighborhood: 'Bela Vista',
  city: 'São Paulo',
  state: 'SP',
};

/** The host's half: a lookup that knows one CEP and answers when the button below says so. */
export function CepFieldSection(): React.JSX.Element {
  const [value, setValue] = React.useState('');
  const [street, setStreet] = React.useState('-');
  const answer = React.useRef<(() => void) | null>(null);
  return (
    <Section title="CepField" testID="section-cep-field">
      <CepField
        copy={PT_BR_CEP_FIELD_COPY}
        label="Código postal"
        value={value}
        onChange={setValue}
        onLookup={(cep) =>
          new Promise((resolve) => {
            answer.current = () => resolve(cep === PAULISTA.cep ? PAULISTA : null);
          })
        }
        onResolved={(address) => setStreet(address.street ?? '-')}
        onNotFound={() => setStreet('-')}
      />
      <Text testID="cep-field-street">{`Rua: ${street}`}</Text>
      <Button onPress={() => answer.current?.()} testID="cep-field-answer">
        Responder a busca
      </Button>
    </Section>
  );
}
