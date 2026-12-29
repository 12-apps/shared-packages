import { CREDENTIALS_PROVIDER_ID } from '@12-apps/auth';
import { createSessionAuth, type SignInOutcome } from '@12-apps/auth/react/session';
import { Button } from '@12-apps/ui/form/Button';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

/** The backend and the system browser of a phone app, both answered here. */
const phone = { signedIn: false, answer: 'cancelled' as SignInOutcome };

const auth = createSessionAuth({
  basePath: 'https://auth.example/api/auth',
  fetchImpl: async () => ({ ok: true, json: async () => (phone.signedIn ? { user: { name: 'Ana' } } : {}) }) as Response,
  openSignIn: async () => {
    phone.signedIn = phone.answer === 'signed-in';
    return phone.answer;
  },
  forgetSignIn: async () => {
    phone.signedIn = false;
  },
});

function SignInButton({ answer }: { answer: SignInOutcome }): React.JSX.Element {
  const { signIn } = auth.useSession();
  const [said, setSaid] = React.useState('not tried');
  const enter = (): void => {
    phone.answer = answer;
    signIn('google').then(
      () => setSaid('came back'),
      () => setSaid('refused'),
    );
  };
  return (
    <>
      <Button testID={`auth-${answer}`} onPress={enter}>
        {answer}
      </Button>
      <Text testID={`auth-${answer}-said`}>{said}</Text>
    </>
  );
}

function Who(): React.JSX.Element {
  const { session, status, signOut } = auth.useSession();
  return (
    <>
      <Text testID="auth-who">{session?.user?.name ?? status}</Text>
      <Button testID="auth-sign-out" onPress={() => void signOut()}>
        sign out
      </Button>
    </>
  );
}

/**
 * The session of `@12-apps/auth/react/session` (FUT-7308): the host opens the
 * browser through `openSignIn`, and the session is read when the person is back.
 * Its `/csrf` answers no token, so the sign-out request fails as it does offline,
 * and `forgetSignIn` still signs the person out.
 */
export function AuthSessionSection(): React.JSX.Element {
  return (
    <Section title="Auth session" testID="section-auth-session">
      <Text testID="auth-provider-id">{CREDENTIALS_PROVIDER_ID}</Text>
      <auth.SessionProvider>
        <Who />
        <SignInButton answer="cancelled" />
        <SignInButton answer="failed" />
        <SignInButton answer="signed-in" />
      </auth.SessionProvider>
    </Section>
  );
}
