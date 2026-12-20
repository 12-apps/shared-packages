import { Box } from "@mui/material";
import type { JSX } from "react";

import { validateCpfOrCnpj } from "../../../card";
import { useCheckoutCopy } from "../copy-context";
import type { BuyerInfo, CheckoutCustomerField } from "../types";
import { useCheckoutComponents } from "../ui";

import { complaintOf, inputAttributesOf, nameOf, placeholderOf } from "./buyer-inline";
import { FIELD_CAP_FROM_PX, FIELD_WIDE_MAX, SaveProfileRow } from "./cpf-top";
import type { PaymentListCopy } from "./types";

type Copy = PaymentListCopy["buyer"];

/**
 * One field the chosen way to pay asks in the bar, in the CPF's own look
 * (FUT-7561): its name — "Celular" — and the provider's reason under it ("a
 * InfinitePay pede para pagar pelo app") inside a native <label> that names the
 * input with both, then the field, full width on a phone and ~280px on a
 * computer. A started value that is not one yet says so at once — "O celular
 * precisa de DDD e 9 dígitos." for a landline.
 */
function AskedField({ field, buyer, onBuyerChange, copy, provider }: {
  field: CheckoutCustomerField;
  buyer: BuyerInfo;
  onBuyerChange: (buyer: BuyerInfo) => void;
  copy: Copy;
  provider: string | null;
}): JSX.Element {
  const { Input, Text } = useCheckoutComponents();
  const fieldCopy = useCheckoutCopy().card.fields;
  const value = buyer[field.key] ?? "";
  const complaint = complaintOf(field, value, copy, (typed) => validateCpfOrCnpj(typed, fieldCopy));
  return (
    <Box component="label" sx={{ display: "flex", flexDirection: "column", gap: 0.75 }}>
      <Box component="span" sx={{ display: "flex", flexDirection: "column" }}>
        <Text variant="body" size="sm" as="span">
          {nameOf(field, copy)}
        </Text>
        <Text variant="body" size="sm" color="secondary" as="span">
          {copy.cpfHint(provider)}
        </Text>
      </Box>
      <Box sx={(t) => ({ width: "100%", [`@container (min-width: ${FIELD_CAP_FROM_PX}px)`]: { maxWidth: t.spacing(FIELD_WIDE_MAX) } })}>
        <Input
          {...inputAttributesOf(field.key)}
          variant="outlined"
          size="md"
          fullWidth
          required
          placeholder={placeholderOf(field.key, copy)}
          value={value}
          error={Boolean(complaint)}
          helperText={complaint}
          onChange={(event) => onBuyerChange({ ...buyer, [field.key]: event.target.value })}
          data-testid={`list-buyer-${field.key}`}
        />
      </Box>
    </Box>
  );
}

/**
 * The details the chosen way to pay asks besides the CPF, in the bar under it
 * (FUT-7561, owner's note on FUT-7528 q1: "a depender da forma de pgto precisa
 * ser o celular ao invés do cpf"): the fields its provider chain requires and
 * the buyer arrived without — "Celular" for InfinitePay — then "Salvar meus
 * dados para a próxima compra", which covers them, once, under the last field.
 * Nothing for a choice that asks nothing (Pix manual, a door row, a wallet).
 */
export function BarAsked({ asked, buyer, onBuyerChange, copy, provider, withSave = true }: {
  /** Never the CPF: that is the block above ({@link CpfTop}). */
  asked: readonly CheckoutCustomerField[];
  buyer: BuyerInfo;
  onBuyerChange: (buyer: BuyerInfo) => void;
  copy: Copy;
  /** The store's provider, named in the reason — `null` when it published no name. */
  provider: string | null;
  /** Offer "Salvar meus dados" under the fields. */
  withSave?: boolean;
}): JSX.Element | null {
  if (asked.length === 0) return null;
  return (
    <Box data-testid="list-bar-asked" sx={{ display: "flex", flexDirection: "column", gap: 1.5, containerType: "inline-size" }}>
      {asked.map((field) => (
        <AskedField key={field.key} field={field} buyer={buyer} onBuyerChange={onBuyerChange} copy={copy} provider={provider} />
      ))}
      {withSave ? <SaveProfileRow /> : null}
    </Box>
  );
}
