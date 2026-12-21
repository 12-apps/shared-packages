import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";

import { NEW_CARD, cardCompleteButCvv, type CardDetails, type CardFieldErrors, type SavedCard } from "../../../card";
import { useSavedCardList } from "../card-sources";
import { useCheckoutCopy } from "../copy-context";
import type { BuyerInfo, CheckoutCustomerField, CheckoutProviderConfig, PaymentMethod } from "../types";

import { askedFields, cardComplete, lastUsedCard, onlineRows, preselection, raisedMethod, soleOption, type OnlineCapability, type OnlineRow } from "./choice";
import { useChoiceUpkeep, useStableIds } from "./choice-upkeep";
import { isTaxId, topCpfField } from "./top-cpf";
import type { CheckoutListChoice, CheckoutOnlineChoice } from "./types";
import type { ListWallet } from "./use-capability";

const EMPTY_CARD: CardDetails = { number: "", holder: "", expiry: "", cvv: "" };

/**
 * The longest card holder's name a pre-fill may carry. The strictest
 * provider rule for the card holder's name the tokenizers send (`holder.trim()`)
 * is 30 characters; a longer account name is left for the buyer to shorten.
 */
const HOLDER_PREFILL_MAX = 30;
/** Letters (any script), spaces and the punctuation a printed name carries, typographic apostrophe included. */
const HOLDER_PREFILL_CHARACTERS = /^[\p{L}\p{M}'\u2019 .-]+$/u;

/**
 * The card holder's name as the new card opens with it (FUT-3811): the
 * account holder's name as stored, trimmed, never re-cased — or empty when
 * there is no name, or one a provider would refuse as a card holder's.
 */
export function holderPrefill(name: string | undefined): string {
  // NFC first, so a name stored decomposed counts each accented letter once.
  const trimmed = name?.normalize("NFC").trim() ?? "";
  if (trimmed.length < 2 || trimmed.length > HOLDER_PREFILL_MAX) return "";
  return HOLDER_PREFILL_CHARACTERS.test(trimmed) ? trimmed : "";
}

/** The card the buyer pays with, as the list holds it before any order exists. */
export interface ListCard {
  saved: SavedCard[];
  /** A saved card's id, `NEW_CARD` for the fields, or `null` when none is chosen. */
  selection: string | null;
  setSelection: (selection: string | null) => void;
  card: CardDetails;
  setCard: Dispatch<SetStateAction<CardDetails>>;
  fieldErrors: CardFieldErrors;
  setFieldErrors: Dispatch<SetStateAction<CardFieldErrors>>;
  saveCard: boolean;
  setSaveCard: (save: boolean) => void;
  complete: boolean;
  /** Only the CVV is missing — what a refusal that kept the card leaves (FUT-4401). */
  cvvOnly?: boolean;
}

/** Everything the one list holds, and nothing it raises. */
export interface ListState {
  rows: OnlineRow[];
  /**
   * The saved cards answered and the one preselection ran (FUT-3849). Until
   * then nothing may be offered to tap: the preselected card opens its chips
   * when it lands and moves every row below it, under the buyer's finger.
   */
  settled: boolean;
  choice: CheckoutListChoice | null;
  choose: (next: CheckoutListChoice) => void;
  /**
   * The choice while it is still the one the buyer made through `choose` — the
   * row's radio, the keyboard, the bar's nudge, "Prefere pagar com cartão?" —
   * and `null` once a preselection or the upkeep replaced it. A new object for
   * each `choose`, so a row keys its reveal on it (FUT-7610 R5).
   */
  chosenByBuyer: CheckoutListChoice | null;
  card: ListCard;
  /**
   * The buyer's own details the chosen online option asks for in the bar, under
   * the CPF (FUT-7561) — the hand-off provider's mobile (K4). Never the CPF: that is `top`.
   */
  asked: CheckoutCustomerField[];
  /** What {@link asked} would be were `choice` chosen — the focus a choice moves (FUT-7561). */
  askedFor: (choice: CheckoutOnlineChoice) => CheckoutCustomerField[];
  /** The CPF asked at the top of Pagamento, or `null` (FUT-3685, E1/E2). */
  top: CheckoutCustomerField | null;
  /** Every online method the list offers, wallets included — what the top CPF is decided over (R2). */
  methods: PaymentMethod[];
}

/**
 * The card the buyer is typing or has picked. It outlives every order raised
 * under it: the charge reads it when the 5-second bar fills, and a refusal
 * brings the buyer back to it as they left it.
 *
 * The holder opens on `holder` ({@link holderPrefill}) — read once, as the
 * initial state: the buyer's profile is settled before the list mounts, and
 * what they type or clear afterwards is theirs, never written over.
 */
export function useListCard(saved: SavedCard[], holder = ""): ListCard {
  const fieldCopy = useCheckoutCopy().card.fields;
  const [selection, setSelection] = useState<string | null>(null);
  const [card, setCard] = useState<CardDetails>(() => ({ ...EMPTY_CARD, holder }));
  const [fieldErrors, setFieldErrors] = useState<CardFieldErrors>({});
  const [saveCard, setSaveCard] = useState(false);
  const complete = useMemo(() => cardComplete(card, fieldCopy), [card, fieldCopy]);
  const cvvOnly = useMemo(() => !complete && cardCompleteButCvv(card, fieldCopy), [complete, card, fieldCopy]);
  return { saved, selection, setSelection, card, setCard, fieldErrors, setFieldErrors, saveCard, setSaveCard, complete, cvvOnly };
}

/**
 * Preselect ONCE, when the saved cards answer — never over a choice the buyer
 * already made, and never again after they made one (M7). With nothing the
 * buyer's history picks, a list's only option is chosen ({@link soleOption}).
 */
function usePreselect(
  loaded: boolean,
  rows: readonly OnlineRow[],
  saved: readonly SavedCard[],
  fresh: boolean,
  lastMethod: "PIX" | "CARD" | null,
  doorIds: readonly string[],
  apply: (choice: CheckoutListChoice, selection: string | null) => void,
  touched: { current: boolean },
): boolean {
  const done = useRef(false);
  // Set in the same effect as the preselection, so the render that first
  // draws the rows already holds the choice they will keep.
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (done.current || touched.current || !loaded) return;
    done.current = true;
    const pick = preselection(rows, saved, fresh, lastMethod) ?? soleOption(rows, doorIds);
    if (pick) apply(pick.choice, pick.selection);
    setSettled(true);
  }, [loaded, rows, saved, fresh, lastMethod, doorIds, apply, touched]);
  return settled;
}

/**
 * The card chosen again: the one used last (else the head of the saved list) —
 * or, for a buyer back from a refused card (FUT-1145), no saved card at all
 * (that one may be the card that failed), or the fields when nothing is saved.
 */
function reopenedSelection(cards: readonly SavedCard[], fresh: boolean): string | null {
  const head = lastUsedCard(cards);
  if (!head) return NEW_CARD;
  return fresh ? null : head.id;
}

/**
 * The card selection a choice opens on, or `undefined` when it opens no card.
 * Coming back to the card from another option starts on the head of the saved
 * list again (FN:420), or on the fields when there is none; what was typed in
 * them is kept. The debit row always types one: a saved card is charged as
 * credit (FUT-3754).
 */
function cardOpenedBy(
  previous: CheckoutListChoice | null,
  next: CheckoutListChoice,
  cards: readonly SavedCard[],
  fresh: boolean,
): string | null | undefined {
  if (next.kind !== "online" || next.method !== "CARD") return undefined;
  const sameRow = previous?.kind === "online" && previous.method === "CARD" && previous.funding === next.funding;
  if (sameRow) return undefined;
  return next.funding === "DEBIT" ? NEW_CARD : reopenedSelection(cards, fresh);
}

/**
 * The one list's state (FUT-3591). Picking an option changes THIS and nothing
 * else: no order, no charge, no request — the bar's button is the only thing
 * that raises (M7). The host hears about every change through
 * `onChoiceChange`, which is how its door options learn they are chosen.
 */
/** What the list's state is built from. */
interface ListStateInput {
  config: CheckoutProviderConfig | null;
  capability: OnlineCapability;
  tenantSlug: string | undefined;
  /** Back here after a refused card (FUT-1145): no saved card is selected for them. */
  fresh: boolean;
  arrivedWith: BuyerInfo | undefined;
  taxIdOnFile: boolean;
  /** The buyer's last online method, from the host (FUT-3611). */
  lastMethod?: "PIX" | "CARD" | null;
  onChoiceChange?: (choice: CheckoutListChoice | null) => void;
  /** The wallets the block above the list draws — each raises a CARD order. */
  wallets?: readonly ListWallet[];
  /** "Alterar" on the payer line revealed the CPF at the top (E2 → E1). */
  revealed?: boolean;
  /** The host's door rows' ids, in order — a sole option among them is chosen (FUT-3942). */
  doorIds?: readonly string[];
}

export function useListState(input: ListStateInput): ListState {
  const { capability } = input;
  const rows = useMemo(() => onlineRows(capability), [capability]);
  const { cards, loaded } = useSavedCardList(input.tenantSlug);
  // The account holder's name, as the card holder's (FUT-3811).
  const card = useListCard(cards, holderPrefill(input.arrivedWith?.name));
  const [choice, setChoice] = useState<CheckoutListChoice | null>(null);
  const touched = useRef(false);
  // The object `choose` set: the same reference as `choice` until anything else sets it.
  const [picked, setPicked] = useState<CheckoutListChoice | null>(null);
  const { setSelection } = card;
  const apply = useCallback(
    (next: CheckoutListChoice, selection: string | null) => {
      setChoice(next);
      if (selection !== null) setSelection(selection);
    },
    [setSelection],
  );
  const doorIds = useStableIds(input.doorIds);
  const settled = usePreselect(loaded, rows, cards, input.fresh, input.lastMethod ?? null, doorIds, apply, touched);
  const choose = useCallback(
    (next: CheckoutListChoice) => {
      touched.current = true;
      setPicked(next);
      setChoice((previous) => {
        const selection = cardOpenedBy(previous, next, cards, input.fresh);
        if (selection !== undefined) setSelection(selection);
        return next;
      });
    },
    [cards, setSelection, input.fresh],
  );
  const lastMethod = input.lastMethod ?? null;
  useChoiceUpkeep({ settled, touched, choice, setChoice, apply, rows, doorIds, cards, fresh: input.fresh, lastMethod });
  const { onChoiceChange } = input;
  useEffect(() => {
    onChoiceChange?.(choice);
  }, [choice, onChoiceChange]);
  const askedFor = useCallback(
    (method: CheckoutOnlineChoice) =>
      askedFields({
        chain: input.config?.chain,
        method: raisedMethod(method, capability.offered),
        arrivedWith: input.arrivedWith,
        taxIdOnFile: input.taxIdOnFile,
      }).filter((field) => !isTaxId(field)),
    [input.config, capability.offered, input.arrivedWith, input.taxIdOnFile],
  );
  const asked = useMemo(() => (choice?.kind === "online" ? askedFor(choice.method) : []), [choice, askedFor]);
  const methods = useMemo(() => offeredOnline(rows, capability.offered, input.wallets ?? []), [rows, capability.offered, input.wallets]);
  const top = useMemo(
    () =>
      topCpfField({
        chain: input.config?.chain,
        methods,
        arrivedWith: input.arrivedWith,
        taxIdOnFile: input.taxIdOnFile,
        revealed: input.revealed ?? false,
      }),
    [input.config, methods, input.arrivedWith, input.taxIdOnFile, input.revealed],
  );
  const chosenByBuyer = picked !== null && picked === choice ? choice : null;
  return { rows, settled, choice, choose, chosenByBuyer, card, asked, askedFor, top, methods };
}

/** The chain methods the list's rows and wallets would raise, each once. */
function offeredOnline(rows: readonly OnlineRow[], offered: PaymentMethod[] | null, wallets: readonly ListWallet[]): PaymentMethod[] {
  const methods = new Set<PaymentMethod>();
  for (const row of rows) if (!row.disabled) methods.add(raisedMethod(row.method, offered));
  if (wallets.length > 0) methods.add("CARD");
  return [...methods];
}
