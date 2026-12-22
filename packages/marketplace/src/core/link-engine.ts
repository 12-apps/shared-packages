import {
  appLinkState,
  cancelAppLink,
  checkAppLink,
  hasAppLinking,
  selectAppMerchant,
  startAppLink,
  sweepAppLinks,
  type AppLinkPendingView,
} from "./app-linking";
import { connectionCameOn, runAfterLink, type AfterLinkJobPayload, type AfterLinkOutcome } from "./after-link";
import type { MarketplaceIntegrationView } from "./integration";
import {
  finishLink,
  linkState,
  linkedMerchants,
  selectLinkedMerchant,
  startLink,
  type LinkFailure,
  type LinkFinished,
  type LinkPendingView,
} from "./linking";
import type { LinkedMerchant } from "./linking-port";
import type { EngineContext } from "./ports";
import type { MarketplaceProvider } from "./types";

/**
 * The engine's linking surface (FUT-5613, centralized since FUT-5798): one
 * entry per call, dispatched to the centralized app's half (`./app-linking`)
 * when the adapter declares `appLinking`, else to the code flow (`./linking`).
 */
export interface MarketplaceLinkEngine {
  /**
   * Whether this store can link this marketplace through the software's own
   * app (FUT-5613), and the linking it left in progress. `available` is false
   * when the adapter links nothing, the host configured no app for it, or the
   * link table is not composed: the store's own credentials still work.
   */
  linkState(input: {
    clientId: string;
    provider: MarketplaceProvider;
    environment?: "SANDBOX" | "PRODUCTION";
  }): Promise<{ available: boolean; pending: LinkPendingView | null }>;
  /** Ask for the portal code; the verifier stays sealed server-side. Replaces an earlier attempt. */
  startLink(input: {
    clientId: string;
    provider: MarketplaceProvider;
    environment?: "SANDBOX" | "PRODUCTION";
  }): Promise<{ kind: "started"; pending: LinkPendingView } | LinkFailure>;
  /** Exchange the pasted authorization code for the store's tokens; select the merchant when only one. */
  finishLink(input: {
    clientId: string;
    provider: MarketplaceProvider;
    authorizationCode: string;
    actorId: string | null;
    enabled?: boolean;
  }): Promise<LinkFinished | LinkFailure>;
  /** The merchants a linked connection's grant covers. */
  linkedMerchants(input: {
    clientId: string;
    provider: MarketplaceProvider;
  }): Promise<{ kind: "listed"; merchants: LinkedMerchant[] } | LinkFailure>;
  /** Choose the marketplace store of a linked connection whose grant covers several. */
  selectLinkedMerchant(input: {
    clientId: string;
    provider: MarketplaceProvider;
    merchantId: string;
    /** Who picked it, for the audit line of a connection unarchived by the pick (centralized linking). */
    actorId?: string | null;
  }): Promise<
    { kind: "selected"; integration: MarketplaceIntegrationView } | LinkFailure
  >;
  /**
   * Centralized linking (FUT-5798): ask the app's list NOW ("Já autorizei ·
   * verificar agora", the screen's first read and every read after a hint),
   * renewing the attempt. Refused UNAVAILABLE for a marketplace that links
   * through codes.
   */
  checkLink(input: {
    clientId: string;
    provider: MarketplaceProvider;
  }): Promise<
    | {
        kind: "checked";
        pending: LinkPendingView | null;
        merchants: LinkedMerchant[];
      }
    | LinkFailure
  >;
  /** End this store's linking in progress (Cancelar). Nothing else changes. */
  cancelLink(input: {
    clientId: string;
    provider: MarketplaceProvider;
  }): Promise<void>;
  /**
   * The host's periodic job (every 30 s): every centralized attempt still
   * waiting asks the app's list; answers the stores whose authorization this
   * pass saw, for the host to hint their screens. Asks nothing when none waits.
   */
  sweepLinks(input?: {
    half?: boolean;
  }): Promise<{
    seen: { clientId: string; provider: string }[];
    waiting: number;
  }>;
  /** Tell the marketplace what it must hear of a connected store (the `marketplace.after-link` job's body, FUT-7710). */
  runAfterLink(payload: AfterLinkJobPayload, attempt: { attempt: number; maxAttempts: number }): Promise<AfterLinkOutcome>;
}

/** A centralized attempt in the one pending shape the routes answer. */
const appPendingView = (pending: AppLinkPendingView): LinkPendingView => ({
  userCode: "",
  verificationUrl: pending.portalUrl,
  verificationUrlComplete: pending.portalUrl,
  expiresAt: pending.expiresAt,
  mode: "app",
  seenAt: pending.seenAt,
  checkedAt: pending.checkedAt,
});

const NO_CODE: LinkFailure = {
  kind: "refused",
  code: "UNAVAILABLE",
  status: null,
  message: "this marketplace links without a code",
};

/** The linking methods, bound to the engine's context; spread into the engine. */
export function linkEngine(ctx: EngineContext): MarketplaceLinkEngine {
  const app = (provider: MarketplaceProvider) => hasAppLinking(ctx, provider);
  return {
    linkState: async (input) => {
      if (!app(input.provider)) return linkState(ctx, input);
      const state = await appLinkState(ctx, input);
      return {
        available: state.available,
        pending: state.pending ? appPendingView(state.pending) : null,
      };
    },
    startLink: async (input) => {
      if (!app(input.provider)) return startLink(ctx, input);
      const started = await startAppLink(ctx, input);
      return started.kind === "started"
        ? { kind: "started", pending: appPendingView(started.pending) }
        : started;
    },
    finishLink: async (input) => {
      if (app(input.provider)) return NO_CODE;
      const finished = await finishLink(ctx, input);
      // With no store picked yet, the pick is what connects it.
      if (finished.kind === "linked" && finished.integration.externalMerchantId)
        await connectionCameOn(ctx, input.clientId, finished.integration);
      return finished;
    },
    linkedMerchants: async (input) => {
      if (!app(input.provider)) return linkedMerchants(ctx, input);
      const checked = await checkAppLink(ctx, input);
      return checked.kind === "checked"
        ? { kind: "listed", merchants: checked.merchants }
        : checked;
    },
    selectLinkedMerchant: async (input) => {
      const picked = app(input.provider)
        ? await selectAppMerchant(ctx, input)
        : await selectLinkedMerchant(ctx, input);
      if (picked.kind === "selected")
        await connectionCameOn(ctx, input.clientId, picked.integration);
      return picked;
    },
    checkLink: async (input) => {
      if (!app(input.provider))
        return {
          kind: "refused",
          code: "UNAVAILABLE",
          status: null,
          message: null,
        };
      const checked = await checkAppLink(ctx, input);
      return checked.kind === "checked"
        ? {
            ...checked,
            pending: checked.pending ? appPendingView(checked.pending) : null,
          }
        : checked;
    },
    cancelLink: (input) => cancelAppLink(ctx, input),
    sweepLinks: (input) => sweepAppLinks(ctx, input),
    runAfterLink: (payload, attempt) => runAfterLink(ctx, payload, attempt),
  };
}
