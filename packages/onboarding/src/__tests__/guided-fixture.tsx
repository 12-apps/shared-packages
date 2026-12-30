import { vi } from "vitest";

import { createWebOnboarding } from "../create-web-onboarding";
import type { GuidedSectionProps } from "../guided-section";
import type { OnboardingStateSnapshot, OnboardingStore } from "../types";

export const FRESH: OnboardingStateSnapshot = {
  featureKey: "payments",
  status: "not_started",
  step: null,
  data: {},
  startedAt: null,
  completedAt: null,
};

/** A store that answers with what it was given, as the endpoints do. */
export function memoryStore() {
  const kept: OnboardingStateSnapshot = { ...FRESH };
  const keep = (next: Partial<OnboardingStateSnapshot>) => ({ ...Object.assign(kept, next) });
  const save = vi.fn<OnboardingStore["save"]>(async (patch) =>
    keep({ status: patch.status, step: patch.step ?? kept.step, data: { ...kept.data, ...patch.data } }),
  );
  const dismiss = vi.fn<OnboardingStore["dismiss"]>(async () => keep({ status: "dismissed" }));
  const reset = vi.fn<OnboardingStore["reset"]>(async () => keep(FRESH));
  return { save, dismiss, reset };
}

/** The bound surface over a two-step flow, each step's content written by `button`. */
export function guidedFlow(button: (label: string, onPress: () => void) => React.JSX.Element) {
  const store = memoryStore();
  const { Provider, Section } = createWebOnboarding({ featureKey: "payments", store });
  const flow: GuidedSectionProps = {
    title: "Receive payments",
    description: "Connect the provider first.",
    startLabel: "Start",
    editLabel: "Edit",
    collapseLabel: "Close",
    configuredTitle: "Payments connected",
    steps: [
      { id: "connect", label: "Connect", render: (nav) => button("Next", () => nav.next({ provider: "acme" })) },
      { id: "confirm", label: "Confirm", render: (nav) => button(`Finish ${String(nav.data.provider)}`, () => nav.next()) },
    ],
    completedContent: (nav) => button("Restart", nav.restart),
    devReset: true,
    dataTestId: "guided",
  };
  const page = (
    <Provider initialState={null}>
      <Section {...flow} />
    </Provider>
  );
  return { page, store, flow, Provider, Section };
}
