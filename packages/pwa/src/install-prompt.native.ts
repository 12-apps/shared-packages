/**
 * "This app can be installed", asked on a device: it already is.
 *
 * `offer` is `"none"`, the answer an installed web app gets, so a host's invite
 * stays hidden by the check it already makes. The diagnostic is sent as in a
 * browser, with `installed` and `standalone` true: working as designed.
 */
import { useEffect, useRef } from "react";

import {
  type InstallPromptState,
  NOTHING_TO_OFFER,
  type UseInstallPromptOptions,
} from "./install-prompt.contract";
import { isHandheld, isIosInstallable, isStandalone } from "./platform.native";

export { isHandheld, isIosInstallable, isStandalone };
export type {
  BeforeInstallPromptEvent,
  EarlyInstallStash,
  InstallOffer,
  InstallPromptState,
  UseInstallPromptOptions,
} from "./install-prompt.contract";

/** One object for every render: nothing about it can change. */
const INSTALLED: InstallPromptState = {
  offer: "none",
  // What the web does with no prompt held: resolve, having opened nothing.
  install: () => Promise.resolve(),
  dismiss: () => undefined,
};

export function useInstallPrompt({
  enabled,
  onDiagnostic,
}: UseInstallPromptOptions): InstallPromptState {
  const reported = useRef(false);

  useEffect(() => {
    if (!enabled || reported.current || !onDiagnostic) return;
    reported.current = true;
    onDiagnostic(NOTHING_TO_OFFER, {
      installed: true,
      dismissed: false,
      hasDeferred: false,
      earlyScriptPresent: false,
      earlyEventHeld: false,
      earlyEventFiredAt: null,
      iosInstallable: isIosInstallable(),
      standalone: isStandalone(),
    });
  }, [enabled, onDiagnostic]);

  return INSTALLED;
}
