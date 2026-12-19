import type { Meta, StoryObj } from "@storybook/react-vite";

import { ON_FILE, ON_PAGE, SAVED, scene } from "./payment-list-scene";

/**
 * THE PAGAMENTO STEP AS ONE LIST (FUT-3591/3592), against a real mount.
 *
 * The frame around it — the page colour, the 512px column, the "4 Pagamento"
 * step card — is HOST chrome, drawn here only so the list can be looked at
 * the way the entrega checkout will hold it; it is not part of the package.
 * So are the door options: a host's `CheckoutDoorOption[]`, kept as plain
 * state here (the real ones come from the host's own settlement package).
 *
 * The card runs in the server's stub mode, where every card settles — a
 * refusal is the provider's own (`declines` / `ambiguous` on the store), as
 * in the "states" stories.
 */
const meta: Meta = { title: "Checkout/Pagamento — one list" };
export default meta;

/** A returning buyer: CPF on file, a saved Visa — the card comes chosen and Pagar is live. */
export const SavedCard: StoryObj = scene({ chain: [ON_PAGE], instruments: SAVED, amountCents: 2700 }, { taxIdOnFile: true, buyer: ON_FILE });

/** A new buyer: no CPF, no card — nothing chosen; the CPF is asked in the bar once Pix or a card is chosen (FUT-7528). */
export const NewBuyer: StoryObj = scene({ chain: [ON_PAGE], amountCents: 2700 }, { taxIdOnFile: false, buyer: { name: "Ana Teste" } });

/** A store that finishes on its own page: one "Pix ou cartão" row, and the buyer's mobile asked inside it. */
export const HandOffStore: StoryObj = scene(
  {
    chain: [{ name: "boreal", methods: ["PIX", "CARD"], stub: true, publicKey: null, hosted: true, checkoutScreen: "hosted-link", customerSchema: [{ key: "phone", type: "MOBILE", required: true }] }],
    amountCents: 2700,
  },
  { taxIdOnFile: false, buyer: { name: "Ana Teste" }, onNavigate: () => undefined },
);

/** Online only — no door options: one heading, no "PAGAR NA ENTREGA". */
export const OnlineOnly: StoryObj = scene({ chain: [ON_PAGE], instruments: SAVED, amountCents: 2700 }, { taxIdOnFile: true, buyer: ON_FILE }, { withDoor: false });

/** Paid by a card they did not save last time: "Cartão de crédito" comes chosen, its fields open, "Salvar cartão" unticked (FUT-4317). */
export const LastCardNotSaved: StoryObj = scene({ chain: [ON_PAGE], amountCents: 2700 }, { taxIdOnFile: true, buyer: ON_FILE }, { lastMethod: "CARD" });

/** The host's own rows right under "Total" (`afterTotal`, FUT-6728): in the bar's summary sheet on a phone. */
export const AfterTotal: StoryObj = scene({ chain: [ON_PAGE], instruments: SAVED, amountCents: 2700 }, { taxIdOnFile: true, buyer: ON_FILE }, { afterTotal: true });

/** The same on a computer: the line under "Total" in the summary column. */
export const AfterTotalDesktop: StoryObj = scene({ chain: [ON_PAGE], instruments: SAVED, amountCents: 2700 }, { taxIdOnFile: true, buyer: ON_FILE }, { afterTotal: true, desktop: true });

/** A new buyer on a computer: Pix or a card chosen asks the CPF in the "Resumo do pedido" column, above the button (FUT-7528). */
export const NewBuyerDesktop: StoryObj = scene({ chain: [ON_PAGE], amountCents: 2700 }, { taxIdOnFile: false, buyer: { name: "Ana Teste" } }, { desktop: true });

/** The same buyer on a computer: the whole width, the summary column beside the step (FUT-4317). */
export const LastCardNotSavedDesktop: StoryObj = scene({ chain: [ON_PAGE], amountCents: 2700 }, { taxIdOnFile: true, buyer: ON_FILE }, { lastMethod: "CARD", desktop: true });
