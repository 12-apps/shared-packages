import {
  AiIntegrationOnboarding,
  PT_BR_AI_CAPABILITIES,
  PT_BR_AI_HOST_GUIDES,
  PT_BR_MCP_AI_COPY,
  type AiConnection,
} from '@12-apps/mcp/react';
import {
  createWebOnboarding,
  type GuidedNav,
  type OnboardingStateSnapshot,
  type OnboardingStatus,
  type OnboardingStore,
} from '@12-apps/onboarding';
import { Button } from '@12-apps/ui/form/Button';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

/** Progress kept in the page: what the host's own endpoints would answer. */
function pageStore(first: OnboardingStateSnapshot): OnboardingStore {
  const kept = { ...first };
  const keep = async (next: Partial<OnboardingStateSnapshot>) => ({ ...Object.assign(kept, next) });
  return {
    save: (patch) => keep({ status: patch.status, step: patch.step ?? kept.step, data: { ...kept.data, ...patch.data } }),
    dismiss: () => keep({ status: 'dismissed' }),
    reset: () => keep({ status: 'not_started', step: null, data: {} }),
  };
}

const progress = (featureKey: string, status: OnboardingStatus, step: string | null, host: string): OnboardingStateSnapshot => ({
  featureKey,
  status,
  step,
  data: { selectedHost: host },
  startedAt: null,
  completedAt: null,
});

const connected = (host: AiConnection['host'], clientName: string): AiConnection => ({ clientName, host, lastActiveAt: new Date() });

/** The hosts, `host` with a plugin's address when the step is the one-click `install` only such a host has. */
const hostsAt = (step: string | null, host: string) =>
  PT_BR_AI_HOST_GUIDES('Loja').map((one) =>
    step === 'install' && one.id === host ? { ...one, pluginUrl: 'https://plugins.example/loja' } : one,
  );

/**
 * The connect flow of `@12-apps/mcp/react` (FUT-7313) at one step of `host`'s
 * path, or from the start. `done` is the finished flow, over the board.
 */
export function AiConnectView({ step, host }: { step: string | null; host: string }): React.JSX.Element {
  const [connections, setConnections] = React.useState<AiConnection[]>(
    step === 'done' ? [connected('claude', 'Claude'), connected('chatgpt', 'ChatGPT')] : [],
  );
  const [state] = React.useState(() =>
    step === null ? null : progress('assistants', step === 'done' ? 'completed' : 'in_progress', step === 'done' ? 'confirm' : step, host),
  );
  const [store] = React.useState(() => pageStore(state ?? progress('assistants', 'not_started', null, host)));
  return (
    <AiIntegrationOnboarding
      store={store}
      endpointUrl="https://loja-com-um-nome-bem-comprido.example/api/mcp"
      initialState={state}
      connections={connections}
      featureKey="assistants"
      hosts={hostsAt(step, host)}
      capabilities={PT_BR_AI_CAPABILITIES}
      permissionModel="O assistente vê só o que você vê."
      copy={PT_BR_MCP_AI_COPY}
      connectPrompt={'Registre esta conexão.\nDepois leia o catálogo.'}
      onRetest={() => setConnections([connected('claude', 'Claude')])}
      pollIntervalMs={600_000}
      onDisconnect={(id) => setConnections((live) => live.filter((one) => one.host !== id))}
    />
  );
}

const payments = createWebOnboarding({ featureKey: 'payments', store: pageStore(progress('payments', 'not_started', null, '')) });

const step = (id: string, label: string, action: string) => ({
  id,
  label,
  render: (nav: GuidedNav) => <Button onClick={() => nav.next()}>{action}</Button>,
});

/** The guided section of `@12-apps/onboarding` (FUT-7313) over two steps written here. */
export function GuidedOnboardingView(): React.JSX.Element {
  return (
    <Section title="Guided onboarding" testID="section-guided-onboarding">
      <payments.Provider initialState={null}>
        <payments.Section
          title="Receber pagamentos"
          description="Conecte a conta que recebe as vendas antes de abrir a loja."
          startLabel="Começar"
          editLabel="Editar"
          collapseLabel="Fechar"
          configuredTitle="Pagamentos conectados"
          steps={[step('connect', 'Conectar', 'Continuar'), step('confirm', 'Confirmar', 'Concluir')]}
          completedContent={() => <Text>Conta da loja</Text>}
          devReset
          dataTestId="guided"
        />
      </payments.Provider>
    </Section>
  );
}
