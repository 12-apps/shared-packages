import { useCallback, useEffect, useMemo, useState, type JSX, type ReactNode } from "react";

import type { CheckoutBasketIdentity } from "../basket";
import { CartChangedBoundary } from "../cart-changed";
import { useCheckoutClientApi } from "../client-context";
import { displayTotals } from "../checkout-totals";
import type { CheckoutSummaryLine } from "../payment-summary";
import { usePaymentPixStage } from "../payment-step-layout";
import { PixStageProvider } from "../pix-stage";
import { PixView } from "../pix-view";
import { HostedLinkScreen } from "../providers/hosted-link";
import type { BuyerContact, BuyerInfo, CheckoutProviderConfig, PaymentMethod } from "../types";
import type { useCheckoutController } from "../use-checkout-controller";

import { chosenOnlineCents, chosenPrice, columnPrice, priceText, raisedAs, walletCents, walletOwnCents } from "./choice-price";
import { PaymentListProvider } from "./context";
import { ListBar, WaitingLine } from "./list-bar";
import { ListFace } from "./list-face";
import { TopPart } from "./list-top";
import { ListLayout } from "./summary-column";
import { walletsInPlay } from "./top-cpf";
import type { ListCapability, ListWallet } from "./use-capability";
import type { ListCharge } from "./use-list-charge";
import type { ListState } from "./use-list-state";
import type { CheckoutListChoice, CheckoutPaymentList } from "./types";
import { useListCapability } from "./use-capability";
import { useListCharge } from "./use-list-charge";
import { useListState } from "./use-list-state";
import { DebitAddressProvider } from "./debit-address";

type Controller = ReturnType<typeof useCheckoutController>;

interface PaymentListStepProps {
  c: Controller;
  list: CheckoutPaymentList;
  cart: {
    totalLabel: string;
    totalItems: number;
    identity?: CheckoutBasketIdentity;
    /** The cart's lines, for the "Resumo do pedido" column on a computer (L4). */
    lines?: CheckoutSummaryLine[];
    /** The host's fee and discount rows, for the same column. */
    discountLines?: ReactNode;
  };
  /** Settling a balance: its totals win, and its basket is no signal. */
  totalOverride?: { label: string; items: number };
  providerConfig: CheckoutProviderConfig | null | undefined;
  tenantSlug: string | undefined;
  taxIdOnFile: boolean;
  /** Which document is on file, when the host knows (FUT-4080). */
  taxIdKindOnFile: "CPF" | "CNPJ" | null;
  /** What the buyer arrived with — the asked fields are decided against it. */
  defaultBuyer: BuyerInfo | undefined;
  saveBuyerContact?: (contact: BuyerContact) => void;
  /** The Dados step's consent sentence — the list asks it beside the details it asks. */
  consentLabel: string;
  pollIntervalMs?: number;
  /**
   * The host's Apple Pay merchant-validation port (FUT-472), server-side.
   * Without it the list offers no Apple Pay: its session could only abort.
   */
  validateApplePayMerchant?: (validationURL: string) => Promise<unknown>;
  /** Apple Pay through Apple's SDK in other browsers (FUT-5372) — `CheckoutFlowProps.applePayQrCode`. */
  applePayQrCode?: boolean;
}

/** The store's provider name, as its chain head published it — `null` when it did not. */
function providerName(config: CheckoutProviderConfig | null): string | null {
  return config?.chain?.[0]?.displayName?.trim() || null;
}

/** "Abrindo a página da InfinitePay…": the hand-off is under way, the bar says what it waits for. */
function HandOffFace({ props, method }: { props: PaymentListStepProps; method: PaymentMethod }): JSX.Element {
  const config = props.providerConfig ?? null;
  const { c, list } = props;
  return (
    <>
      <HostedLinkScreen order={null} buyer={c.buyer} config={config} method={method} onResolved={c.handleResolved} />
      <ListBar summary={list.summary} summaryInfo={list.summaryInfo}>
        <WaitingLine text={list.copy.handOffWaiting(providerName(config))} />
      </ListBar>
    </>
  );
}

/** The hand-off was started, until the raise for it is refused. */
function useHandingOff(createError: string | null): [boolean, () => void] {
  const [handingOff, setHandingOff] = useState(false);
  useEffect(() => {
    if (createError) setHandingOff(false);
  }, [createError]);
  return [handingOff, useCallback(() => setHandingOff(true), [])];
}

/** "Prefere pagar com cartão?" — back to the list, with that method chosen. */
function usePreferMethod(c: Controller, choose: ListState["choose"]): (method: PaymentMethod) => void {
  const { setMethod } = c;
  return useCallback(
    (method: PaymentMethod) => {
      setMethod(method);
      choose({ kind: "online", method: method === "PIX" ? "PIX" : "CARD" });
    },
    [setMethod, choose],
  );
}

/**
 * "Alterar" on the payer line opens the CPF in the bar (E2 → E1); "Manter o
 * CPF salvo" closes it, putting back the CPF the buyer arrived with — a CPF
 * typed in between is dropped, never sent.
 */
function useReveal(c: Controller, arrivedWith: BuyerInfo | undefined) {
  const [revealed, setRevealed] = useState(false);
  const { buyer, setBuyer } = c;
  const onKeepSavedCpf = useCallback(() => {
    setBuyer({ ...buyer, taxId: arrivedWith?.taxId });
    setRevealed(false);
  }, [buyer, setBuyer, arrivedWith]);
  return useMemo(() => ({ revealed, onRevealCpf: () => setRevealed(true), onKeepSavedCpf }), [revealed, onKeepSavedCpf]);
}

/**
 * The wallet waiting for the CPF in the bar (FUT-7559, owner's pick q2 A): set
 * by a wallet pressed without it, kept through its sheet's cancel or refusal
 * (the field and the typed CPF stay in the bar), and dropped when the buyer
 * chooses a door row — paying at the door, no wallet is waiting.
 */
function useWalletWait(state: ListState): { walletWait: ListWallet | null; onWalletWait: (wallet: ListWallet | null) => void } {
  const [walletWait, onWalletWait] = useState<ListWallet | null>(null);
  const door = state.choice?.kind === "door";
  useEffect(() => {
    if (door) onWalletWait(null);
  }, [door]);
  return { walletWait, onWalletWait };
}

/** The list face, with what the step gathered for it. */
function ListFaceFor({ props, state, charge, cap, onHandOff, reveal }: {
  props: PaymentListStepProps;
  state: ListState;
  charge: ListCharge;
  cap: ListCapability;
  onHandOff: () => void;
  reveal: { revealed: boolean; onRevealCpf: () => void; onKeepSavedCpf: () => void };
}): JSX.Element {
  const { c, cart, totalOverride } = props;
  const wait = useWalletWait(state);
  const config = props.providerConfig ?? null;
  return (
    <ListFace
      c={c}
      list={props.list}
      state={state}
      charge={charge}
      cap={cap}
      config={config}
      total={displayTotals(totalOverride, cart).label}
      provider={providerName(config)}
      taxIdOnFile={props.taxIdOnFile}
      taxIdKindOnFile={props.taxIdKindOnFile}
      tenantSlug={props.tenantSlug}
      basket={totalOverride ? undefined : cart.identity}
      pollIntervalMs={props.pollIntervalMs ?? 2500}
      saveBuyerContact={props.saveBuyerContact}
      onHandOff={onHandOff}
      revealed={reveal.revealed}
      onRevealCpf={reveal.onRevealCpf}
      onKeepSavedCpf={reveal.onKeepSavedCpf}
      walletWait={wait.walletWait}
      onWalletWait={wait.onWalletWait}
    />
  );
}

/**
 * Everything a debit row needs besides the provider's claim (FUT-3754): a
 * billing address — the host's, or one the row can ask with the host's CEP
 * lookup (FUT-4109) — its words for the row, and a client that can ask for the
 * 3-D Secure session. Missing any one, there is no row.
 */
function useDebitReady(list: CheckoutPaymentList): boolean {
  const client = useCheckoutClientApi();
  const address = Boolean(list.billingAddress) || (list.billingLookup !== undefined && list.copy.debit?.address !== undefined);
  return address && list.copy.debit !== undefined && client.threeDSecureSession !== undefined;
}

/** The host's CEP lookup, only when the pack has the words for the row's address fields. */
function debitLookup(list: CheckoutPaymentList): CheckoutPaymentList["billingLookup"] {
  return list.copy.debit?.address ? list.billingLookup : undefined;
}

/**
 * Starts the top's chunk the moment the list knows it MAY draw a top
 * (FUT-3711): a wallet ready, or one the chain head DECLARES (readiness —
 * pay.js, the device, the host's price — arrives only after the first
 * render). So the top is in hand when it is drawn. The top is the wallets
 * only: the CPF is asked in the bar, which is not deferred (FUT-7528, FUT-7559).
 */
function PreloadTop({ cap, config }: { cap: ListCapability; config: CheckoutProviderConfig | null }): JSX.Element | null {
  if (!walletsInPlay(cap.wallets.length, config)) return null;
  return <TopPart.Preload />;
}

/**
 * The column's credit and "A pagar" rows (FUT-3711) — only with all three of
 * the host's credit, amount due and words, and only while the button charges
 * the amount due: an ONLINE option, or, when the host opts in with
 * `credit.appliesAtDoor` (FUT-3582), a DOOR option too. Otherwise a door
 * option or no choice charges the cart's total, so "Total" stands alone.
 */
function creditRows(list: CheckoutPaymentList, choice: CheckoutListChoice | null): CreditRows | undefined {
  if (!list.credit || !list.amountDueLabel || !list.copy.amountDue) return undefined;
  const { label, amountLabel } = list.credit;
  const dueLabel = dueLabelFor(list, choice, list.amountDueLabel);
  return dueLabel === undefined ? undefined : { label, amountLabel, dueTitle: list.copy.amountDue, dueLabel };
}

type CreditRows = { label: string; amountLabel: string; dueTitle: string; dueLabel: string };

/** The host's own door remainder, when it opted in; door rows carry no method price while credited. */
function doorDueLabel(list: CheckoutPaymentList, id: string, hostDue: string): string | undefined {
  if (!list.credit?.appliesAtDoor) return undefined;
  return list.door?.find((door) => door.id === id)?.totalLabel ?? hostDue;
}

/** The "A pagar" amount for the chosen option, or `undefined` when no credit rows are drawn for it. */
function dueLabelFor(list: CheckoutPaymentList, choice: CheckoutListChoice | null, hostDue: string): string | undefined {
  if (choice?.kind === "door") return doorDueLabel(list, choice.id, hostDue);
  if (choice?.kind !== "online") return undefined;
  // A priced row names its own amount due (FUT-4416); the host's otherwise.
  const price = chosenPrice(list, choice);
  return price ? priceText(list.copy, price) : hostDue;
}

/** Which price a payment raised again after the cart moved is for (FUT-4416): Pix's, or the chosen row's. */
function regeneratedAs(list: CheckoutPaymentList, method: PaymentMethod, choice: CheckoutListChoice | null) {
  return raisedAs(list, method === "PIX" ? { method: "PIX" } : choice?.kind === "online" ? choice : null);
}

/**
 * What the charge reads of the host's prices (FUT-4416): the cents the chosen
 * row and the wallets ask, and which price a fresh order is raised for — none
 * of it for an unpriced list.
 */
function chargePrices(list: CheckoutPaymentList, choice: CheckoutListChoice | null) {
  const online = choice?.kind === "online" ? choice : null;
  return {
    priced: { choice: chosenOnlineCents(list, choice), wallets: walletOwnCents(list) },
    raiseAs: list.prices ? { choice: raisedAs(list, online), wallets: "WALLET" as const } : undefined,
  };
}

/**
 * The column's lines. A cart checkout draws the cart's, whatever `list.lines`
 * says; beside a READY total (a settlement) the cart is not what is being paid,
 * so the host's own lines are drawn when it gives them (FUT-3692), else none.
 */
function summaryLines(list: CheckoutPaymentList, props: Pick<PaymentListStepProps, "cart" | "totalOverride">): CheckoutSummaryLine[] | undefined {
  return props.totalOverride ? list.lines : props.cart.lines;
}

/**
 * The Pagamento step as ONE list (FUT-3591, FUT-3592) — see `./types.ts`.
 *
 * Three faces, chosen from what the controller holds: the raised PIX (its code
 * and the wait), a hand-off on its way to the provider's page, and otherwise
 * the list with its bar. Nothing here raises on a pick; the bar's button is
 * the only way an order is made, and the card's 5-second bar is the buyer's
 * chance to stop it (no confirmation dialog: owner, 2026-10-14).
 */
export function PaymentListStep(props: PaymentListStepProps): JSX.Element {
  const { c, list } = props;
  const config = props.providerConfig ?? null;
  const debitReady = useDebitReady(list);
  // The wallets' sheets open at the wallets' own price (FUT-4416), else the host's total, as before.
  const cap = useListCapability(config, walletCents(list), props.validateApplePayMerchant, debitReady, {
    qrCode: props.applePayQrCode === true,
  });
  const reveal = useReveal(c, props.defaultBuyer);
  const { revealed } = reveal;
  const state = useListState({
    config,
    capability: cap,
    tenantSlug: props.tenantSlug,
    fresh: c.freshInstrument,
    arrivedWith: props.defaultBuyer,
    taxIdOnFile: props.taxIdOnFile,
    lastMethod: list.lastMethod,
    onChoiceChange: list.onChoiceChange,
    wallets: cap.wallets,
    revealed,
    doorIds: list.door?.map((option) => option.id),
  });
  const charge = useListCharge({ ...c, cartTotal: displayTotals(props.totalOverride, props.cart).label, dueCents: list.totalCents, ...chargePrices(list, state.choice) });
  const column = useMemo(() => columnPrice(list, state.choice), [list, state.choice]);
  const [handingOff, startHandOff] = useHandingOff(c.createError);
  const pixStage = usePaymentPixStage(cap, usePreferMethod(c, state.choose));
  const pix = c.order?.method === "PIX" ? c.order : null;
  const consent = useMemo(
    () => ({ label: props.consentLabel, checked: c.saveProfile, onChange: c.setSaveProfile }),
    [props.consentLabel, c.saveProfile, c.setSaveProfile],
  );
  const face = pix ? (
    <PixView order={pix} onResolved={c.handleResolved} pollIntervalMs={props.pollIntervalMs} />
  ) : handingOff ? (
    <HandOffFace props={props} method={c.method ?? "PIX"} />
  ) : (
    <ListLayout
      hostTarget={list.summaryTarget}
      lines={summaryLines(list, props)}
      moneyLines={props.cart.discountLines}
      totalLabel={displayTotals(props.totalOverride, props.cart).label}
      credit={creditRows(list, state.choice)}
      priced={column}
      afterMethod={list.afterMethodLines}
      afterTotal={list.afterTotal}
    >
      <ListFaceFor props={props} state={state} charge={charge} cap={cap} onHandOff={startHandOff} reveal={reveal} />
    </ListLayout>
  );
  return (
    <PaymentListProvider list={list} onLeavePix={c.dropOrder} consent={consent}>
      <DebitAddressProvider given={list.billingAddress} lookup={debitLookup(list)}>
        <PixStageProvider stage={pixStage}>
          <PreloadTop cap={cap} config={config} />
          <CartChangedBoundary
            order={c.order}
            creating={c.creating}
            onGenerate={(method) => void c.startPayment(method, undefined, regeneratedAs(list, method, state.choice))}
            refresh={c.refresh}
            basket={props.totalOverride ? undefined : props.cart.identity}
            actionInBar={Boolean(pix)}
          >
            {face}
          </CartChangedBoundary>
        </PixStageProvider>
      </DebitAddressProvider>
    </PaymentListProvider>
  );
}
