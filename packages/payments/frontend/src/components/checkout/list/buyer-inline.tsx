import { formatCpfOrCnpj, isIncompleteCpfOrCnpj, taxIdInput } from "../../../card";
import { fieldSatisfied } from "../buyer-fields";
import type { CheckoutCustomerField } from "../types";

import type { PaymentListCopy } from "./types";

/**
 * What the buyer's own fields share — their names, complaints, `<input>`
 * attributes and empty words — wherever the bar draws them: the CPF block
 * (`./cpf-top.tsx`, FUT-3685) and the fields the chosen way to pay asks
 * besides it (`./bar-asked.tsx`, FUT-7561). No field is asked inside a row
 * any more.
 */

type Copy = PaymentListCopy["buyer"];

/** A field's name — "Celular", "CPF ou CNPJ". */
export function nameOf(field: CheckoutCustomerField, copy: Copy): string {
  const names: Record<CheckoutCustomerField["key"], string> = {
    taxId: copy.cpf,
    phone: copy.phone,
    name: copy.name,
    email: copy.email,
  };
  return names[field.key];
}

/**
 * The sentence under a field the buyer has started and not finished. The
 * document takes a CPF or a CNPJ (FUT-4080): short of either length it says
 * how long each is, at a full length that fails its check digits it asks for a
 * valid one.
 */
export function complaintOf(field: CheckoutCustomerField, value: string, copy: Copy, taxIdInvalid: (v: string) => string | undefined): string | undefined {
  if (!value.trim() || fieldSatisfied(field, value)) return undefined;
  if (field.key === "taxId") return isIncompleteCpfOrCnpj(value) ? copy.cpfIncomplete : taxIdInvalid(value);
  if (field.key === "phone") return copy.phoneIncomplete;
  return undefined;
}

/**
 * What each field holds, said to the browser on its `<input>` (FUT-4104,
 * FUT-4105): the type that opens the right keyboard on a phone — `@` for the
 * e-mail, digits for the phone — and the autocomplete token that lets the
 * browser offer the saved value. HTML has no token for a CPF or a CNPJ; its
 * stable `name` is what a form history or a password manager matches.
 */
const INPUT_TYPES: Record<CheckoutCustomerField["key"], "text" | "email" | "tel"> = {
  taxId: "text",
  phone: "tel",
  name: "text",
  email: "email",
};

const AUTOCOMPLETE: Partial<Record<CheckoutCustomerField["key"], string>> = {
  name: "name",
  email: "email",
  phone: "tel",
};

/**
 * The `<input>` attributes that say what `key` holds — its type, autocomplete
 * token, `name` and a stable id — one field of each in the bar.
 */
export function inputAttributesOf(key: CheckoutCustomerField["key"]): { type: "text" | "email" | "tel"; autoComplete?: string; name: string; id: string } {
  return { type: INPUT_TYPES[key], autoComplete: AUTOCOMPLETE[key], name: key, id: `checkout-buyer-${key}` };
}

const PLACEHOLDERS: Partial<Record<CheckoutCustomerField["key"], string>> = {
  taxId: "000.000.000-00",
  phone: "(00) 00000-0000",
};

/**
 * What an empty field shows. The document's comes from the pack — "CPF ou
 * CNPJ" (FUT-4080): the CPF mask told a buyer holding a company card that the
 * field wanted a CPF, and either mask alone says the same of the other. A
 * pack without it keeps the CPF mask.
 */
export function placeholderOf(key: CheckoutCustomerField["key"], copy: Copy): string | undefined {
  if (key === "taxId") return copy.taxIdPlaceholder ?? PLACEHOLDERS.taxId;
  return PLACEHOLDERS[key];
}

/**
 * The document as the field shows it — masked as a CPF or a CNPJ by its length
 * and shape — and as the buyer state keeps it: its characters without
 * punctuation (FUT-4080), an alphanumeric CNPJ's letters uppercased (FUT-590),
 * which is what the charge, the order and "Salvar meus dados" then carry.
 */
export const taxIdField = { shown: formatCpfOrCnpj, kept: taxIdInput } as const;
