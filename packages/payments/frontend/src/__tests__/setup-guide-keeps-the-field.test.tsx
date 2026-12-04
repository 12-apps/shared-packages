// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { MerchantSettingsView, ProviderSetupGuide } from '@12-apps/payments-backend';

import type { PaymentsSettingsClient } from '../client';
import { PaymentProviderSettings } from '../components/PaymentProviderSettings';
import type { PaymentsSettingsLiveSignal } from '../components/settings-live';
import { PT_BR_PAYMENTS_SETTINGS_COPY } from '../components/settings-pt-BR';

/**
 * The credential field is ONE input for as long as the owner can type in it
 * (FUT-6180).
 *
 * The form renders inside the walkthrough's step card, or, while no
 * walkthrough is known, in a bare "unguided" box. Each time the walkthrough
 * went from unknown to known — its first answer, and every refetch a config
 * change starts — the form moved from one to the other, which is a NEW
 * `<input>`. Whatever was being typed at that moment went into the old one and
 * was lost, and "Salvar" stayed disabled (a host's e2e timed out on exactly
 * that button). Now no field is drawn before the walkthrough's first answer,
 * and a refetch keeps the walkthrough on screen until the new one answers.
 */

const INFINITEPAY = {
  name: 'infinitepay',
  displayName: 'InfinitePay',
  urlSlug: 'infinite-pay',
  capabilities: { methods: ['PIX', 'CARD'], tokenization: 'REDIRECT', activationCharge: true },
  authMode: 'credentials',
  credentialSchema: [
    {
      key: 'handle',
      label: 'InfiniteTag ($usuario)',
      secret: false,
      required: true,
      pattern: '^\\$[a-zA-Z0-9][a-zA-Z0-9._-]{2,}$',
    },
  ],
};

function view(status: string): MerchantSettingsView {
  return {
    providers: [INFINITEPAY],
    configs: [
      {
        provider: 'infinitepay',
        enabled: false,
        environment: 'SANDBOX',
        status,
        chargeVerifiedAt: null,
        environments: {
          SANDBOX: { handle: { configured: false, hint: null } },
          PRODUCTION: { handle: { configured: false, hint: null } },
        },
      },
    ],
    providerChain: [],
    activeProvider: null,
  } as unknown as MerchantSettingsView;
}

const GUIDE = {
  stages: [
    { id: 'handle', label: 'Informar InfiniteTag' },
    { id: 'enable', label: 'Habilitar o Checkout' },
  ],
  sections: [
    { id: 'handle', title: 'Passo 1 · Informe sua InfiniteTag', steps: [] },
    { id: 'enable', title: 'Passo 2 · Habilite o Checkout Integrado', steps: [] },
  ],
  activeStage: 0,
} as unknown as ProviderSetupGuide;

/** A client whose walkthrough answers only when the test says so. */
function fakeClient() {
  const state = { status: 'UNVERIFIED', guideCalls: 0 };
  const held: Array<() => void> = [];
  const client = {
    baseUrl: '/api/payments',
    getSettings: () => Promise.resolve(view(state.status)),
    getSetupGuide: () => {
      state.guideCalls += 1;
      return new Promise<ProviderSetupGuide | null>((resolve) => held.push(() => resolve(GUIDE)));
    },
  } as unknown as PaymentsSettingsClient;
  return {
    client,
    setStatus: (next: string) => {
      state.status = next;
    },
    guideCalls: () => state.guideCalls,
    answerGuide: async () => {
      await act(async () => {
        held.splice(0).forEach((answer) => answer());
      });
    },
  };
}

function mount(client: PaymentsSettingsClient, live?: PaymentsSettingsLiveSignal) {
  render(
    <PaymentProviderSettings
      client={client}
      copy={PT_BR_PAYMENTS_SETTINGS_COPY}
      selectedProvider="infinite-pay"
      onProviderChange={() => undefined}
      live={live}
    />,
  );
}

const field = () => screen.queryByLabelText(/^InfiniteTag/) as HTMLInputElement | null;

describe('the credential field outlives the walkthrough answers (FUT-6180)', () => {
  it('is drawn only once the first walkthrough answer is in', async () => {
    const api = fakeClient();
    mount(api.client);
    await screen.findByTestId('payments-provider-settings');
    await waitFor(() => expect(api.guideCalls()).toBe(1));

    const early = field();
    await api.answerGuide();
    await screen.findByTestId('payments-setup-section-handle');

    expect(early).toBeNull();
    expect(field()).not.toBeNull();
  });

  it('keeps the same input, and what was typed, through a walkthrough refetch', async () => {
    const api = fakeClient();
    const listeners: Array<() => void> = [];
    mount(api.client, {
      live: true,
      subscribe: (listener) => {
        listeners.push(listener);
        return () => undefined;
      },
    });
    await waitFor(() => expect(api.guideCalls()).toBe(1));
    await api.answerGuide();
    await screen.findByTestId('payments-setup-section-handle');

    const input = field();
    expect(input).not.toBeNull();
    fireEvent.change(input!, { target: { value: '$loja-de-teste' } });

    // A config change the screen hears about moves the progress key, and the
    // walkthrough is fetched again. Its answer is still out.
    api.setStatus('FAILED');
    act(() => listeners.forEach((listener) => listener()));
    await waitFor(() => expect(api.guideCalls()).toBe(2));

    expect(field()).toBe(input);
    await api.answerGuide();

    expect(field()).toBe(input);
    expect(field()?.value).toBe('$loja-de-teste');
    expect((screen.getByTestId('payments-save') as HTMLButtonElement).disabled).toBe(false);
  });
});
