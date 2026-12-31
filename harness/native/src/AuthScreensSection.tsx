import {
  AccessCard,
  createWebAccountDeletion,
  createWebAuthSettings,
  createWebEmailAuth,
  PT_BR,
  PT_BR_PAGES,
  PT_BR_SETTINGS,
  type ScreensSession,
} from '@12-apps/auth/react';
import { Button } from '@12-apps/ui/form/Button';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

const json = (body: unknown): Response => new Response(JSON.stringify(body), { status: 200 });

/** The app's session, answered here: any password signs in. */
const useSession = (): ScreensSession => ({
  signInWithPassword: async () => ({ ok: true, url: '/' }),
});

const auth = createWebEmailAuth({
  basePath: 'https://shop.example/api/auth/email',
  copy: PT_BR,
  pages: PT_BR_PAGES,
  useSession,
  client: {
    fetchImpl: async () => json({ data: { enabled: true, hasPassword: true } }),
  },
});

const settings = createWebAuthSettings({
  client: {
    read: async () => ({ settings: { enabled: true, requireEmailVerification: false }, audit: [] }),
    save: async (patch) => ({ settings: { enabled: true, requireEmailVerification: false, ...patch }, audit: [] }),
  },
  copy: PT_BR_SETTINGS,
  formatWhen: (iso) => iso,
});

const REPORT = {
  state: 'active',
  purgeAt: null,
  graceDays: 15,
  blockers: [],
  forfeits: [{ kind: 'credit', label: 'Padaria Sol', amount: 'R$ 18,50', href: '/creditos' }],
  confirm: 'password',
  freshSignIn: false,
  canSchedule: true,
};

/** What the host's own router was asked for, read by the spec. */
const visits = { say: (_url: string): void => undefined };

const deletion = createWebAccountDeletion(
  {
    mount: 'https://shop.example/api/account-deletion',
    facts: { goes: ['Seu perfil', 'Seus endereços'], stays: ['Seus pedidos, sem seu nome'] },
    timeZone: 'America/Sao_Paulo',
    fetchImpl: async (_url, init) => json({ data: init?.method === 'POST' ? { purgeAt: '2027-01-14T15:00:00.000Z' } : REPORT }),
    navigate: (url) => visits.say(url),
  },
  { useSession: () => ({ signIn: async () => undefined, signOut: async () => undefined }) },
);

/**
 * The screens of `@12-apps/auth/react` (FUT-9320), each over answers written
 * here: the sign-in page, the password card, the platform's switches, the card
 * of a store and the deletion of an account.
 */
export function AuthScreensSection(): React.JSX.Element {
  const [said, setSaid] = React.useState('');
  React.useEffect(() => {
    visits.say = setSaid;
    return () => {
      visits.say = () => undefined;
    };
  }, []);
  return (
    <Section title="Auth screens" testID="section-auth-screens">
      <Stack gap={3}>
        <Text testID="auth-screens-said">{said}</Text>
        <auth.LoginPage
          callbackUrl="/"
          onSignedIn={() => setSaid('signed in')}
          onForgotPassword={() => setSaid('forgot')}
          emailEnabled
        />
        <auth.PasswordSecurityCard />
        <settings.page />
        <AccessCard
          brand={{ name: 'Padaria Sol', initials: 'PS', color: '#7a1f3d' }}
          title="Entrar"
          footer={<Button>Continuar</Button>}
        >
          <Text>Use seu e-mail.</Text>
        </AccessCard>
        <deletion.DeleteAccountPage forfeitAction={() => 'Usar ou pedir devolução do crédito antes de excluir'} />
      </Stack>
    </Section>
  );
}
