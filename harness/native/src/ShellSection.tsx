import { createNativeAppShell, useSidebarRail, type NativeAppShellConfig } from '@12-apps/app-shell/react';
import { Button } from '@12-apps/ui/form/Button';
import { Text } from '@12-apps/ui/typography/Text';
import { StorageProvider, type UiStorage } from '@12-apps/ui/utility/Storage';
import { QueryClient } from '@tanstack/react-query';
import * as React from 'react';

import { Section } from './Section';

const API = 'https://loja.example/api';

/** The store a phone app binds, kept in memory here. */
const kept = new Map<string, string>();
const store: UiStorage = {
  getItem: (key) => kept.get(key) ?? null,
  setItem: (key, value) => void kept.set(key, value),
  removeItem: (key) => void kept.delete(key),
};

/** The backend: a signed-in person, whose terms are out of date until they accept. */
const backend = { stale: true };
const fetchImpl: typeof fetch = async (input, init) => {
  const url = String(input);
  if (init?.method === 'POST') backend.stale = false;
  const body = url.startsWith(`${API}/auth/`)
    ? { user: { name: 'Ana' } }
    : { data: { stale: backend.stale, version: 'v2' } };
  return { ok: true, status: 200, json: async () => body } as Response;
};

const reports: string[] = [];

const config: NativeAppShellConfig = {
  brand: { name: 'Ferragens Norte' },
  onCrash: (error) => void reports.push(error instanceof Error ? error.message : String(error)),
  queryClient: new QueryClient(),
  apiBase: API,
  fetchImpl,
  consent: {
    termsHref: 'https://loja.example/condicoes',
    privacyHref: 'https://loja.example/privacidade',
  },
  messages: {
    routeErrorTitle: 'Algo deu errado',
    routeErrorRetry: 'Tentar de novo',
    routeUpdate: {
      title: 'Há uma versão nova',
      body: 'Esta tela mudou desde que você abriu a loja.',
      retry: 'Carregar a versão nova',
    },
    consentTitle: 'Atualizamos as condições da loja',
    consentBody: 'As condições de uso mudaram. Leia e aceite para continuar comprando.',
    consentWhyTitle: 'Por que isso apareceu agora',
    consentWhyBody: 'As condições mudaram desde a última vez que você entrou na sua conta.',
    consentTermsLink: 'Ler as condições de uso',
    consentPrivacyLink: 'Ler a política de privacidade',
    consentAccept: 'Li e aceito as condições',
  },
};

/** The scheme is the factory's, so each one is a shell of its own, built once. */
const SHELLS = {
  light: createNativeAppShell({ ...config, theme: { mode: 'light' } }),
  dark: createNativeAppShell({ ...config, theme: { mode: 'dark' } }),
};
type Shell = (typeof SHELLS)['light'];

function Who({ shell }: { shell: Shell }): React.JSX.Element {
  const { session, status } = shell.useSession();
  return <Text testID="shell-who">{session?.user?.name ?? status}</Text>;
}

/** The sidebar's rail, mounted and unmounted, so a remount reads the store. */
function Nav(): React.JSX.Element {
  const [open, setOpen] = React.useState(true);
  return (
    <>
      {open ? <Rail /> : null}
      <Button testID="shell-nav" onPress={() => setOpen((now) => !now)}>
        {open ? 'Fechar o menu' : 'Abrir o menu'}
      </Button>
    </>
  );
}

function Rail(): React.JSX.Element {
  const [rail, toggle] = useSidebarRail('loja-sidebar.ana');
  return (
    <Button testID="shell-rail" onPress={toggle}>
      {rail ? 'Menu recolhido' : 'Menu aberto'}
    </Button>
  );
}

/** A screen from an older build, whose button is the boundary's own reload. */
function OldScreen(): React.JSX.Element {
  const [broken, setBroken] = React.useState(false);
  if (broken) throw Object.assign(new Error('chunk 7 is gone'), { name: 'ChunkLoadError' });
  return (
    <Button testID="shell-break" onPress={() => setBroken(true)}>
      Abrir a tela antiga
    </Button>
  );
}

function Reports(): React.JSX.Element {
  const [count, setCount] = React.useState(0);
  return (
    <Button testID="shell-reports" onPress={() => setCount(reports.length)}>
      {`Falhas avisadas: ${count}`}
    </Button>
  );
}

/**
 * The shell of an app from the PUBLISHED tarball of `@12-apps/app-shell/react`:
 * the session, the consent gate and its two documents, the crash screen and the
 * nav's memory, each drawn by the native build of `@12-apps/ui`.
 */
export function ShellSection({ mode }: { mode: 'light' | 'dark' }): React.JSX.Element {
  const shell = SHELLS[mode];
  return (
    <Section title="App shell" testID="section-shell">
      <StorageProvider binding={store}>
        <shell.Provider>
          <Who shell={shell} />
          <Nav />
          <shell.RouteErrorBoundary resetKey="tela">
            <OldScreen />
          </shell.RouteErrorBoundary>
          <Reports />
        </shell.Provider>
      </StorageProvider>
    </Section>
  );
}
