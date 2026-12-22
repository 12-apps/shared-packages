import type { NinetyNineFoodAdapterCopy } from "./copy";

/**
 * The 99Food adapter's pt-BR pack: 99Food's cancellation codes in the words a
 * store reads. A host passes this pack by hand: choosing the language is a line
 * in the host's diff.
 */
export const NINETY_NINE_FOOD_ADAPTER_COPY_PT_BR = {
  reasonLabels: {
    1010: "Item indisponível",
    1020: "Restaurante fechado",
    1030: "Muitos pedidos no momento",
    1040: "Acidente ou falta de água ou luz",
    1050: "Cliente pediu o cancelamento",
    1060: "Restaurante sem entregador",
    1070: "Cardápio desatualizado",
    1071: "Pedido fora da área de entrega",
    1072: "Área de risco",
    1073: "Cliente golpista / trote",
    1074: "Taxas ou promoções",
    1080: "Outro motivo",
  },
  missingStreetNumber: "s/n",
} as const satisfies NinetyNineFoodAdapterCopy;
