import { Box } from "@mui/material";
import type { JSX, RefObject } from "react";

import { taxIdKind } from "../../../card";
import type { PaymentMethod } from "../types";

import { BarAsked } from "./bar-asked";
import { raisedMethod } from "./choice";
import { CpfTop } from "./cpf-top";
import { barWallet, type ListFaceProps } from "./face-facts";
import { focusCpf } from "./focus-moves";
import { PayerLine } from "./payer-line";
import { cpfInBar, cpfProvider } from "./top-cpf";

// The CPF in the bar (FUT-7528) is imported, not deferred like the top
// (FUT-3711): a tap on Pix, a card or a wallet waiting for it mounts it and moves the focus into it in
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

/** Whether the CPF block — with "Salvar meus dados" — is on screen: only ever in the bar (FUT-7528, FUT-7559, {@link cpfInBar}). */
function cpfBlockShown(props: ListFaceProps): boolean {
  return cpfInBar({
    top: props.state.top,
    buyer: props.c.buyer,
    chain: props.config?.chain,
    method: raisedOf(props),
    door: props.state.choice?.kind === "door",
    revealed: props.revealed,
    walletWaits: props.walletWait !== null,
  });
}

/**
 * Who is paying, in the bar right above the button (FUT-7528, owner's pick q1
 * A): the CPF block — "CPF ou CNPJ", the provider's reason, the field and
 * "Salvar meus dados para a próxima compra" — while the chosen way to pay needs
 * it, or a wallet waits for it ({@link cpfInBar}), on a computer in the "Resumo do pedido" column the bar
 * goes to; else "Pagando como … · CPF ✓ Alterar" (or "CNPJ ✓") for a buyer
 * with one on file, whose "Alterar" opens the block here, in its place. Under
 * either, the fields the chosen way to pay asks besides the CPF — "Celular"
 * for InfinitePay ({@link BarAsked}, FUT-7561), with "Salvar meus dados" moved
 * under them.
 *
 * One wrapper whether the Celular is asked or not, so the CPF block stays
 * mounted as it comes and goes — the field it holds is the same element, with
 * the buyer's focus and caret, and nothing about it re-runs (FUT-7528 round 2
 * F1); empty, it draws no row in the bar.
 */
export function BarPayer({ props, root }: { props: ListFaceProps; root: RefObject<HTMLElement | null> }): JSX.Element {
  const asked = askedShown(props);
  const who = cpfBlockShown(props) && props.state.top ? <BarCpf props={props} withSave={asked.length === 0} /> : <Payer props={props} root={root} />;
  return (
    <Box data-testid="list-bar-buyer" sx={{ display: "flex", flexDirection: "column", gap: 1.5, "&:empty": { display: "none" } }}>
      {who}
      {asked.length > 0 ? <BarAsked asked={asked} buyer={props.c.buyer} onBuyerChange={props.c.setBuyer} copy={props.list.copy.buyer} provider={props.provider} /> : null}
    </Box>
  );
}

/**
 * The details the chosen way to pay asks besides the CPF, under it in the bar
 * (FUT-7561): "Celular" for InfinitePay. A wallet never asks them — none
 * while the bar's button pays with one ({@link barWallet}) — and a door row or
 * Pix manual asks nothing. A wallet that waited for its CPF ends its wait when
 * a row is chosen, even though `walletWait` outlives it (FUT-7559): the row's
 * Celular is then asked here, or Pagar would be held with no field to type it
 * (FUT-7561 R1 F1).
 */
function askedShown(props: ListFaceProps): ListFaceProps["state"]["asked"] {
  return payingHere(props) && barWallet(props) === null ? props.state.asked : [];
}

/**
 * "Pagando como … · CPF ✓ Alterar" for a buyer with a document on file, or
 * nothing. "Alterar" opens the field and puts the buyer in it, inside the tap
 * (iOS opens the keyboard only there) and only then: the field drawn again
 * later — after a charge, which hides the bar's payer — never takes the focus
 * back (FUT-7528 round 2 F1).
 */
function Payer({ props, root }: { props: ListFaceProps; root: RefObject<HTMLElement | null> }): JSX.Element | null {
  const name = props.c.buyer.name?.trim();
  if (!props.taxIdOnFile || !name || props.revealed || !payingHere(props)) return null;
  const reveal = (): void => {
    props.onRevealCpf();
    focusCpf(root.current);
  };
  return <PayerLine copy={props.list.copy} name={name} document={taxIdKind(props.c.buyer.taxId) ?? props.taxIdKindOnFile} onChange={reveal} />;
}

/** The CPF block itself, in the bar: typed last, after a card's fields (FUT-7560); "Salvar meus dados" under the bar's last field (FUT-7561). */
function BarCpf({ props, withSave }: { props: ListFaceProps; withSave: boolean }): JSX.Element | null {
  const { c, state, revealed } = props;
  if (!state.top) return null;
  return (
    <Box data-testid="list-bar-cpf">
      <CpfTop
        field={state.top}
        buyer={c.buyer}
        onBuyerChange={c.setBuyer}
        copy={props.list.copy.buyer}
        provider={cpfProvider(props.config?.chain, state.methods)}
        onKeepSaved={revealed ? props.onKeepSavedCpf : undefined}
        withSave={withSave}
      />
    </Box>
  );
}
