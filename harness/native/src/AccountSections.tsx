import { SocialLoginButton, SocialLoginContainer } from '@12-apps/ui/social-login-button';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';
import { UserAvatar, UserMenu } from '@12-apps/ui/user-avatar';
import * as React from 'react';

import { Section } from './Section';

const SOCIAL_COPY = {
  google: 'Continuar com o Google',
  facebook: 'Continuar com o Facebook',
  apple: 'Continuar com a Apple',
};
const AVATAR_COPY = { signOut: 'Sair', avatarAlt: 'Foto do usuário', unnamedUser: 'Usuário' };

export function UserAvatarSection(): React.JSX.Element {
  const [signedOut, setSignedOut] = React.useState(0);
  return (
    <Section title="UserAvatar" testID="section-user-avatar">
      <Stack direction="row" gap={1} align="center">
        <UserAvatar name="Maria da Silva" size="sm" copy={AVATAR_COPY} />
        <UserAvatar name="Ana" copy={AVATAR_COPY} />
        <UserAvatar size="lg" copy={AVATAR_COPY} />
      </Stack>
      <UserMenu
        user={{ name: 'João Souza', email: 'joao.souza@exemplo.com.br' }}
        onSignOut={() => setSignedOut((count) => count + 1)}
        copy={AVATAR_COPY}
      />
      <Text testID="user-menu-signed-out">{`Saídas: ${signedOut}`}</Text>
    </Section>
  );
}

export function SocialLoginSection(): React.JSX.Element {
  const [asked, setAsked] = React.useState(0);
  const ask = (): void => setAsked((count) => count + 1);
  return (
    <Section title="SocialLogin" testID="section-social-login">
      <SocialLoginContainer title="Entrar" subtitle="Use a sua conta" showDivider dividerText="ou">
        <SocialLoginButton provider="google" copy={SOCIAL_COPY} onClick={ask} dataTestId="social-google" />
        <SocialLoginButton provider="facebook" copy={SOCIAL_COPY} onClick={ask} dataTestId="social-facebook" />
        <SocialLoginButton provider="apple" copy={SOCIAL_COPY} onClick={ask} dataTestId="social-apple" />
      </SocialLoginContainer>
      <Text testID="social-asked">{`Pedidos: ${asked}`}</Text>
      <Stack direction="row" gap={1}>
        <SocialLoginButton provider="google" copy={SOCIAL_COPY} iconOnly fullWidth={false} dataTestId="social-icon-google" />
        <SocialLoginButton provider="facebook" copy={SOCIAL_COPY} iconOnly fullWidth={false} dataTestId="social-icon-facebook" />
        <SocialLoginButton provider="apple" copy={SOCIAL_COPY} iconOnly fullWidth={false} dataTestId="social-icon-apple" />
      </Stack>
      <SocialLoginButton provider="google" copy={SOCIAL_COPY} disabled dataTestId="social-disabled" />
      <SocialLoginButton provider="facebook" copy={SOCIAL_COPY} loading dataTestId="social-loading" />
    </Section>
  );
}
