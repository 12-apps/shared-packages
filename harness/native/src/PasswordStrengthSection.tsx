import { Input } from '@12-apps/ui/form/Input';
import { PasswordStrength } from '@12-apps/ui/form/PasswordStrength';
import { PT_BR_PASSWORD_STRENGTH_COPY } from '@12-apps/ui/pt-BR';
import * as React from 'react';

import { Section } from './Section';

const SHAPES = ['linear', 'steps', 'circular'] as const;

/** A password field with the meter in its three shapes under it; the list only under the first. */
export function PasswordStrengthSection(): React.JSX.Element {
  const [password, setPassword] = React.useState('');
  return (
    <Section title="PasswordStrength" testID="section-password-strength">
      <Input label="Senha" type="password" value={password} onChangeText={setPassword} testID="password-strength-field" />
      {SHAPES.map((variant, index) => (
        <PasswordStrength
          key={variant}
          copy={PT_BR_PASSWORD_STRENGTH_COPY}
          value={password}
          variant={variant}
          showRequirements={index === 0}
          data-testid={`password-strength-${variant}`}
        />
      ))}
    </Section>
  );
}
