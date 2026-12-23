import { PhoneInput } from '@12-apps/ui/form/PhoneInput';
import { PT_BR_PHONE_INPUT_COPY } from '@12-apps/ui/pt-BR';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

/** The host's half: it writes down the last change the field told it. */
export function PhoneInputSection(): React.JSX.Element {
  const [told, setTold] = React.useState('-');
  return (
    <Section title="PhoneInput" testID="section-phone-input">
      <PhoneInput
        copy={PT_BR_PHONE_INPUT_COPY}
        label="Celular"
        onChange={(value, isValid, country) => setTold(`${country} ${isValid ? 'válido' : 'inválido'} ${value}`)}
      />
      <Text testID="phone-input-told">{told}</Text>
    </Section>
  );
}
