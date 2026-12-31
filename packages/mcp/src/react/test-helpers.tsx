import { vi } from "vitest";

import type { OnboardingStateSnapshot, OnboardingStore } from "@12-apps/onboarding";

import type { AiHostGuide } from "../guide";
import { AiIntegrationOnboarding, type AiConnection, type AiIntegrationOnboardingProps } from "./index";
import { PT_BR_MCP_AI_COPY } from "./pt-BR";

/** The connect flow over an invented host, for the tests of both renderers. */

export const COPY = PT_BR_MCP_AI_COPY;
export const ENDPOINT = "https://shop.example/api/mcp";
export const PROMPT = "Register this connection.\nThen read the catalog.";

export const CLAUDE: AiHostGuide = {
  id: "claude",
  label: "Claude.ai",
  brand: "claude",
  kind: "app web",
  steps: ["Open the settings", "Add a connector", "Paste the address", "Sign in", "Turn it on"],
  docs: { label: "Connector guide", url: "https://help.example/connectors" },
  link: { label: "Open Claude", url: "https://claude.example/new" },
};

const PLUGIN_HOST: AiHostGuide = {
  id: "chatgpt",
  label: "ChatGPT",
  brand: "openai",
  kind: "app web",
  steps: ["Install"],
  pluginUrl: "https://plugins.example/shop",
};

/** The first host with `url` behind the button of `step`: its settings, a stage of its own, or its plugin. */
export const hostOf = (step: string, url: string): AiHostGuide => {
  if (step === "install") return { ...CLAUDE, pluginUrl: url };
  const link = { label: "Open Claude", url };
  return step === "configure" ? { ...CLAUDE, link } : { ...CLAUDE, configureStages: [{ id: step, label: "Enable", link, steps: ["Turn it on"] }] };
};

/** Addresses that open nothing, as written and as a browser would still read them. */
export const REFUSED = ["javascript:alert(1)", "java\tscript:alert(1)", " JavaScript:alert(1)", "data:text/html,x", "file:///etc/hosts"];

export const connectionTo = (host: AiConnection["host"]): AiConnection => ({
  clientName: "Claude",
  host,
  lastActiveAt: new Date(),
});

export const saved = (step: string, selectedHost: string): OnboardingStateSnapshot => ({
  featureKey: "assistants",
  status: "in_progress",
  step,
  data: { selectedHost },
  startedAt: null,
  completedAt: null,
});

const store = (): OnboardingStore => {
  const kept: OnboardingStateSnapshot = { ...saved("select", "claude"), status: "not_started", step: null, data: {} };
  const keep = async (next: Partial<OnboardingStateSnapshot>) => ({ ...Object.assign(kept, next) });
  return {
    save: vi.fn<OnboardingStore["save"]>((patch) =>
      keep({ status: patch.status, step: patch.step ?? kept.step, data: { ...kept.data, ...patch.data } }),
    ),
    dismiss: vi.fn<OnboardingStore["dismiss"]>(() => keep({ status: "dismissed" })),
    reset: vi.fn<OnboardingStore["reset"]>(() => keep({ status: "not_started", step: null, data: {} })),
  };
};

export function connectFlow(props: Partial<AiIntegrationOnboardingProps> = {}): React.JSX.Element {
  return (
    <AiIntegrationOnboarding
      store={store()}
      endpointUrl={ENDPOINT}
      initialState={null}
      connections={[]}
      featureKey="assistants"
      hosts={[CLAUDE, PLUGIN_HOST]}
      capabilities={[{ id: "orders", title: "Orders", detail: "What came in today?" }]}
      permissionModel="It sees what you see."
      copy={COPY}
      connectPrompt={PROMPT}
      {...props}
    />
  );
}

/** The browser's clipboard, answering with `write`. */
export function stubClipboard(write: () => Promise<void>): void {
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: vi.fn(write) } });
}

/** What was written to the clipboard, call by call. */
export const copied = (): unknown[][] => vi.mocked(navigator.clipboard.writeText).mock.calls;
