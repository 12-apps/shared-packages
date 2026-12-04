// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { MerchantSettingsView, ProviderSetupGuide } from '@12-apps/payments-backend';

import type { PaymentsSettingsClient } from '../client';
import { PaymentProviderSettings } from '../components/PaymentProviderSettings';
import type { PaymentsSettingsLiveSignal } from '../components/settings-live';
import { PT_BR_PAYMENTS_SETTINGS_COPY } from '../components/settings-pt-BR';

/**
 * The credential field is ONE input for as long as the owner can type in it
 * (FUT-6180).
 *
 * The form rendered in a bare "unguided" box while no walkthrough was known
 * and inside the walkthrough's step card once one was — two different React
 * trees. Each time the walkthrough went from unknown to known (its first
 * answer, and every refetch a config change starts) the form moved from one
 * to the other, which is a NEW `<input>`: whatever was being typed at that
 * moment went into the old one and was lost, and "Salvar" stayed disabled (a
 * host's e2e timed out on exactly that button). Now the walkthrough is chrome
 * drawn AROUND the form (`GuideFrame`), which keeps its place whatever the
 * walkthrough does — answers late, is refetched, fails or never answers — and
 * a failed read is reported through `onError`.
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

/** A second manual-credential provider, to switch to. */
const OTHERPAY = {
  ...INFINITEPAY,
  name: 'otherpay',
  displayName: 'OtherPay',
  urlSlug: 'other-pay',
  credentialSchema: [{ key: 'token', label: 'Token da OtherPay', secret: false, required: true }],
};

function configOf(provider: string, field: string, status: string, stored = false) {
  return {
    provider,
    enabled: false,
    environment: 'SANDBOX',
    status,
    chargeVerifiedAt: null,
    environments: {
      SANDBOX: { [field]: { configured: stored, hint: stored ? '$loja-de-teste' : null } },
      PRODUCTION: { [field]: { configured: false, hint: null } },
    },
  };
}

function view(status: string, stored = false): MerchantSettingsView {
  return {
    providers: [INFINITEPAY, OTHERPAY],
    configs: [configOf('infinitepay', 'handle', status, stored), configOf('otherpay', 'token', status)],
    providerChain: [],
    activeProvider: null,
  } as unknown as MerchantSettingsView;
}

function guideOf(sectionId: string, title: string, activeStage = 0): ProviderSetupGuide {
  return {
    stages: [
      { id: sectionId, label: title },
      { id: 'enable', label: 'Habilitar o Checkout' },
    ],
    sections: [
      { id: sectionId, title, steps: [] },
      { id: 'enable', title: 'Passo 2 · Habilite o Checkout Integrado', steps: [] },
    ],
    activeStage,
  } as unknown as ProviderSetupGuide;
}

const GUIDE = guideOf('handle', 'Passo 1 · Informe sua InfiniteTag');

interface Held {
  provider: string;
  call: number;
  resolve: (guide: ProviderSetupGuide | null) => void;
  reject: (error: unknown) => void;
}

/**
 * A client whose walkthrough answers only when the test says so — with a
 * guide, `null` (none shipped), an error, or never — and whose settings status
 * the test can change: the one fact a refetch keys on here.
 */
function fakeClient() {
  const state = { status: 'UNVERIFIED', stored: false, guideCalls: 0 };
  const held: Held[] = [];
  const client = {
    baseUrl: '/api/payments',
    getSettings: () => Promise.resolve(view(state.status, state.stored)),
    getSetupGuide: (provider: string) => {
      state.guideCalls += 1;
      const call = state.guideCalls;
      return new Promise<ProviderSetupGuide | null>((resolve, reject) =>
        held.push({ provider, call, resolve, reject }),
      );
    },
  } as unknown as PaymentsSettingsClient;
  /** Settle the held walkthrough reads that `which` picks. */
  const settle = async (
    how: (entry: Held) => void,
    which: (entry: Held) => boolean = () => true,
  ) => {
    await act(async () => {
      for (const entry of held.filter(which)) {
        held.splice(held.indexOf(entry), 1);
        how(entry);
      }
    });
  };
  return {
    client,
    setStatus: (next: string) => {
      state.status = next;
    },
    /** A verified, stored tag: the form folds into its ✓ summary. */
    storeVerifiedTag: () => {
      state.status = 'VERIFIED';
      state.stored = true;
    },
    guideCalls: () => state.guideCalls,
    settle,
    answerGuide: () => settle((entry) => entry.resolve(GUIDE)),
    /** Answer the held reads `which` picks (every one by default) with `guide`. */
    answerWith: (guide: ProviderSetupGuide | null, which?: (entry: Held) => boolean) =>
      settle((entry) => entry.resolve(guide), which),
    /** Fail the held reads `which` picks (every one by default) with `error`. */
    failGuide: (error: unknown, which?: (entry: Held) => boolean) =>
      settle((entry) => entry.reject(error), which),
  };
}

type Api = ReturnType<typeof fakeClient>;

function liveSignal() {
  const listeners: Array<() => void> = [];
  const live: PaymentsSettingsLiveSignal = {
    live: true,
    subscribe: (listener) => {
      listeners.push(listener);
      return () => undefined;
    },
  };
  return { live, fire: () => act(() => listeners.forEach((listener) => listener())) };
}

function mount(
  api: Api,
  options: { live?: PaymentsSettingsLiveSignal; onError?: (error: unknown, context: string) => void } = {},
) {
  const element = (selected: string) => (
    <PaymentProviderSettings
      client={api.client}
      copy={PT_BR_PAYMENTS_SETTINGS_COPY}
      selectedProvider={selected}
      onProviderChange={() => undefined}
      live={options.live}
      onError={options.onError}
      // The charge step: on screen only when the walkthrough has no step left.
      renderVerification={({ hidden }) => (hidden ? null : <div data-testid="charge-offered" />)}
    />
  );
  const { rerender } = render(element('infinite-pay'));
  return { open: (selected: string) => rerender(element(selected)) };
}

const field = () => screen.queryByLabelText(/^InfiniteTag/) as HTMLInputElement | null;
const saveEnabled = () => (screen.getByTestId('payments-save') as HTMLButtonElement).disabled === false;

/** The field, focused, holding `value` — as an owner typing leaves it. */
async function typeInto(value: string): Promise<HTMLInputElement> {
  const input = (await screen.findByLabelText(/^InfiniteTag/)) as HTMLInputElement;
  // Through the prototype: the flakiness lint flags every `.focus()` call
  // (see SectionNav.states.test.tsx); the focus assertion stays in `waitFor`.
  await act(async () => {
    HTMLElement.prototype.focus.call(input);
  });
  fireEvent.change(input, { target: { value } });
  await waitFor(() => expect(document.activeElement).toBe(input));
  return input;
}

/** Same node, same text, still focused: nothing the owner typed was lost. */
async function expectKept(input: HTMLInputElement, value: string) {
  expect(field()).toBe(input);
  expect(input.isConnected).toBe(true);
  expect(input.value).toBe(value);
  await waitFor(() => expect(document.activeElement).toBe(input));
}

/** Change the status the screen hears about: the walkthrough is read again. */
async function refetch(api: Api, signal: ReturnType<typeof liveSignal>, status: string) {
  const before = api.guideCalls();
  api.setStatus(status);
  signal.fire();
  await waitFor(() => expect(api.guideCalls()).toBe(before + 1));
}

afterEach(() => cleanup());

describe('the credential field outlives the walkthrough answers (FUT-6180)', () => {
  it('is drawn at once and keeps what is being typed when the first answer lands', async () => {
    const api = fakeClient();
    mount(api);
    await waitFor(() => expect(api.guideCalls()).toBe(1));

    const input = await typeInto('$loja-de-teste');
    await waitFor(() => expect(screen.queryByTestId('payments-setup-section-handle')).toBeNull());

    await api.answerGuide();
    await screen.findByTestId('payments-setup-section-handle');

    await expectKept(input, '$loja-de-teste');
    expect(saveEnabled()).toBe(true);
  });

  it('keeps it through a refetch, in flight and answered', async () => {
    const api = fakeClient();
    const signal = liveSignal();
    mount(api, { live: signal.live });
    await waitFor(() => expect(api.guideCalls()).toBe(1));
    await api.answerGuide();
    await screen.findByTestId('payments-setup-section-handle');
    const input = await typeInto('$loja-de-teste');

    await refetch(api, signal, 'FAILED');
    // In flight the old walkthrough is not shown (it may describe a step
    // already done), and the field stays where it is.
    await waitFor(() => expect(screen.queryByTestId('payments-setup-guide')).toBeNull());
    await expectKept(input, '$loja-de-teste');

    await api.answerGuide();
    await screen.findByTestId('payments-setup-section-handle');
    await expectKept(input, '$loja-de-teste');
    expect(saveEnabled()).toBe(true);
  });

  it('keeps it when a refetch fails, says the next step could not be loaded, and reports once', async () => {
    const api = fakeClient();
    const signal = liveSignal();
    const onError = vi.fn();
    mount(api, { live: signal.live, onError });
    await waitFor(() => expect(api.guideCalls()).toBe(1));
    await api.answerGuide();
    await screen.findByTestId('payments-setup-section-handle');
    const input = await typeInto('$loja-de-teste');

    await refetch(api, signal, 'FAILED');
    const failure = new Error('500');
    await api.failGuide(failure);

    const warning = await screen.findByTestId('payments-setup-guide-unavailable');
    expect(warning.textContent).toContain('Não foi possível carregar o próximo passo.');
    // The step it read before is stale (the refetch ran because progress
    // moved): it is not drawn.
    await waitFor(() => expect(screen.queryByTestId('payments-setup-section-handle')).toBeNull());
    await expectKept(input, '$loja-de-teste');
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith(failure, 'payments.setup-guide');
  });

  it('after a saved tag, a failed refetch shows the ✓ summary and the warning, never the charge', async () => {
    const api = fakeClient();
    api.storeVerifiedTag();
    const signal = liveSignal();
    mount(api, { live: signal.live, onError: vi.fn() });
    await waitFor(() => expect(api.guideCalls()).toBe(1));
    await api.answerWith(guideOf('handle', 'Passo 1 · Informe sua InfiniteTag', 1));
    await screen.findByTestId('payments-setup-section-enable');

    await refetch(api, signal, 'RECONNECT_REQUIRED');
    await api.failGuide(new Error('500'));

    await screen.findByTestId('payments-setup-guide-unavailable');
    expect(screen.getByTestId('payments-credential-summary')).not.toBeNull();
    await waitFor(() => expect(screen.queryByTestId('payments-setup-section-enable')).toBeNull());
    // The walkthrough had a step left before the charge ("Habilite o Checkout
    // Integrado"): a failed read must not skip it.
    await waitFor(() => expect(screen.queryByTestId('charge-offered')).toBeNull());
  });

  it('reads the walkthrough again on "Tentar de novo" and moves focus to the step it brings', async () => {
    const api = fakeClient();
    api.storeVerifiedTag();
    const signal = liveSignal();
    mount(api, { live: signal.live, onError: vi.fn() });
    await waitFor(() => expect(api.guideCalls()).toBe(1));
    await api.answerWith(guideOf('handle', 'Passo 1 · Informe sua InfiniteTag', 1));
    await screen.findByTestId('payments-setup-section-enable');
    await refetch(api, signal, 'RECONNECT_REQUIRED');
    await api.failGuide(new Error('500'));
    const retry = await screen.findByRole('button', { name: 'Tentar de novo' });

    fireEvent.click(retry);
    await waitFor(() => expect(api.guideCalls()).toBe(3));
    await api.answerWith(guideOf('handle', 'Passo 1 · Informe sua InfiniteTag', 1));

    const step = await screen.findByText('Passo 2 · Habilite o Checkout Integrado', {
      selector: '[data-step-title]',
    });
    await waitFor(() => expect(screen.queryByTestId('payments-setup-guide-unavailable')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(step));
  });

  it('reports nothing for a read the owner has left behind', async () => {
    const api = fakeClient();
    const onError = vi.fn();
    const screenOf = mount(api, { onError });
    await waitFor(() => expect(api.guideCalls()).toBe(1));

    screenOf.open('other-pay');
    await waitFor(() => expect(api.guideCalls()).toBe(2));
    await screen.findByLabelText(/^Token da OtherPay/);
    await api.failGuide(new Error('500'), (entry) => entry.provider === 'infinitepay');

    expect(onError).not.toHaveBeenCalled();
  });

  it('draws the form when the first answer fails, and reports it', async () => {
    const api = fakeClient();
    const onError = vi.fn();
    mount(api, { onError });
    await waitFor(() => expect(api.guideCalls()).toBe(1));
    const input = await typeInto('$loja-de-teste');

    await api.failGuide(new Error('500'));

    await waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId('payments-setup-unguided')).not.toBeNull();
    await expectKept(input, '$loja-de-teste');
    expect(saveEnabled()).toBe(true);
  });

  it('can be typed into and saved while the walkthrough never answers', async () => {
    const api = fakeClient();
    mount(api);
    await waitFor(() => expect(api.guideCalls()).toBe(1));

    const input = await typeInto('$loja-de-teste');

    await expectKept(input, '$loja-de-teste');
    expect(saveEnabled()).toBe(true);
  });

  it('stays put for a provider that ships no walkthrough, and reports nothing', async () => {
    const api = fakeClient();
    const onError = vi.fn();
    mount(api, { onError });
    await waitFor(() => expect(api.guideCalls()).toBe(1));
    const input = await typeInto('$loja-de-teste');

    await api.answerWith(null);

    expect(screen.getByTestId('payments-setup-unguided')).not.toBeNull();
    await expectKept(input, '$loja-de-teste');
    expect(onError).not.toHaveBeenCalled();
  });

  it('never shows the walkthrough of a provider the owner has left', async () => {
    const api = fakeClient();
    const screenOf = mount(api);
    await waitFor(() => expect(api.guideCalls()).toBe(1));

    screenOf.open('other-pay');
    await waitFor(() => expect(api.guideCalls()).toBe(2));
    await screen.findByLabelText(/^Token da OtherPay/);

    // InfinitePay's answer lands after the switch: it is not OtherPay's.
    await api.answerWith(GUIDE, (entry) => entry.provider === 'infinitepay');
    await waitFor(() => expect(screen.queryByTestId('payments-setup-section-handle')).toBeNull());
    await waitFor(() => expect(screen.queryByTestId('payments-setup-guide')).toBeNull());

    await api.answerWith(
      guideOf('conta', 'Passo 1 · Informe seu token'),
      (entry) => entry.provider === 'otherpay',
    );
    await screen.findByTestId('payments-setup-section-conta');
  });

  it('ignores an older answer that lands after a newer one', async () => {
    const api = fakeClient();
    const signal = liveSignal();
    mount(api, { live: signal.live });
    await waitFor(() => expect(api.guideCalls()).toBe(1));
    await api.answerGuide();
    await screen.findByTestId('payments-setup-section-handle');

    await refetch(api, signal, 'FAILED');
    await refetch(api, signal, 'VERIFIED');

    // The newer read (call 3) and the older one (call 2) word step 1 apart;
    // the older one lands last and must not win.
    await api.answerWith(
      guideOf('handle', 'Passo 1 · Resposta nova'),
      (entry) => entry.call === 3,
    );
    await screen.findAllByText('Passo 1 · Resposta nova');
    await api.answerWith(GUIDE, (entry) => entry.call === 2);

    expect(screen.getAllByText('Passo 1 · Resposta nova').length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.queryByText('Passo 1 · Informe sua InfiniteTag')).toBeNull());
  });
});
