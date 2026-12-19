import { Box } from "@mui/material";
import { useLayoutEffect, type JSX, type RefObject } from "react";

import { taxIdKind } from "../../../card";
import type { PaymentMethod } from "../types";

import { raisedMethod } from "./choice";
import { CpfTop } from "./cpf-top";
import type { ListFaceProps } from "./face-facts";
import { PayerLine } from "./payer-line";
import { cpfAtTop, cpfInBar, cpfProvider } from "./top-cpf";

// The CPF in the bar (FUT-7528) is imported, not deferred like the top
// (FUT-3711): a tap on Pix or a card mounts it and moves the focus into it in
// the same gesture (`focusCpf`), which a chunk still loading would lose — on
// iOS the keyboard opens only inside the tap.

/**
 * A payment made HERE is still possible: the list offers an online way to pay
 * (a row or a ready wallet) and no door row is chosen — nothing chosen counts,
 * since a wallet pays with no row chosen at all (FUT-3685 review). What the
 * host offers for a payment made here (store credit) and who is paying are
 * shown while this holds.
 */
export function payingHere(props: ListFaceProps): boolean {
  const offersOnline = props.state.rows.length > 0 || props.cap.wallets.length > 0;
  return offersOnline && props.state.choice?.kind !== "door";
}

/** The chain method the chosen online option would raise, or `null`. */
export function raisedOf(props: ListFaceProps): PaymentMethod | null {
  const { choice } = props.state;
  return choice?.kind === "online" ? raisedMethod(choice.method, props.cap.offered) : null;
}

/** Whether the CPF block is drawn in the bar now (FUT-7528, {@link cpfInBar}). */
function barCpfShown(props: ListFaceProps): boolean {
  return cpfInBar({
    top: props.state.top,
    buyer: props.c.buyer,
    chain: props.config?.chain,
    method: raisedOf(props),
    door: props.state.choice?.kind === "door",
    revealed: props.revealed,
    walletsOffered: cpfAtTop(props.cap.wallets.length, props.cpfPinnedInBar),
  });
}

/** Whether the CPF block — with "Salvar meus dados" — is on screen, in the bar or at the top beside the wallets. */
export function cpfBlockShown(props: ListFaceProps): boolean {
  return barCpfShown(props) || (props.state.top !== null && cpfAtTop(props.cap.wallets.length, props.cpfPinnedInBar));
}

/** Move the focus to "Número do cartão" — the next thing to type once the CPF is complete. */
function focusCardNumber(list: HTMLElement | null): void {
  list?.querySelector<HTMLInputElement>('input[data-testid="card-number"]')?.focus();
}

/**
 * Who is paying, in the bar right above the button (FUT-7528, owner's pick q1
 * A): the CPF block — "CPF ou CNPJ", the provider's reason, the field and
 * "Salvar meus dados para a próxima compra" — while the chosen way to pay needs
 * it ({@link cpfInBar}), on a computer in the "Resumo do pedido" column the bar
 * goes to; else "Pagando como … · CPF ✓ Alterar" (or "CNPJ ✓") for a buyer
 * with one on file, whose "Alterar" opens the block here, in its place.
 */
export function BarPayer({ props, list }: { props: ListFaceProps; list: RefObject<HTMLElement | null> }): JSX.Element | null {
  if (barCpfShown(props) && props.state.top) return <BarCpf props={props} list={list} />;
  const name = props.c.buyer.name?.trim();
  if (!props.taxIdOnFile || !name || props.revealed || !payingHere(props)) return null;
  return <PayerLine copy={props.list.copy} name={name} document={taxIdKind(props.c.buyer.taxId) ?? props.taxIdKindOnFile} onChange={props.onRevealCpf} />;
}

/** The CPF block itself, in the bar; a complete CPF moves on to the card number when a new card is chosen. */
function BarCpf({ props, list }: { props: ListFaceProps; list: RefObject<HTMLElement | null> }): JSX.Element | null {
  const { c, state, revealed, onBarCpf } = props;
  // While drawn here the block stays here: a wallet turning ready does not move it. Gone from the bar,
  // it hands the CPF back to the top beside the wallets it holds (FUT-7528 round 3).
  useLayoutEffect(() => {
    onBarCpf(true);
    return () => onBarCpf(false);
  }, [onBarCpf]);
  if (!state.top) return null;
  const typingCard = state.choice?.kind === "online" && state.choice.method === "CARD";
  return (
    <Box data-testid="list-bar-cpf">
      <CpfTop
        field={state.top}
        buyer={c.buyer}
        onBuyerChange={c.setBuyer}
        copy={props.list.copy.buyer}
        provider={cpfProvider(props.config?.chain, state.methods)}
        onComplete={typingCard ? () => focusCardNumber(list.current) : undefined}
        focusOnMount={revealed}
        onKeepSaved={revealed ? props.onKeepSavedCpf : undefined}
      />
    </Box>
  );
}
