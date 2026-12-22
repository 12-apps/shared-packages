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
    1060: "Restaurante sem motoboy",
    1070: "Cardápio desatualizado",
    1071: "Pedido fora da área de entrega",
    1072: "Área de risco",
    1073: "Cliente golpista / trote",
    1074: "Taxas ou promoções",
    1080: "Outro motivo",
  },
  missingStreetNumber: "s/n",
  refusalReasonLabels: {
    preparing: "O pedido está em preparo",
    prepared: "O pedido já está pronto",
    "courier arrived": "O motoboy já chegou na loja",
    "courier taken": "O motoboy já saiu com o pedido",
  },
  refusalWithoutReason: "Recusar sem informar o motivo",
  refundReasonLabels: {
    430001: "Combinado com o cliente: nova entrega",
    430002: "Combinado com o cliente: troca por outro item",
    430003: "O pedido já está com o motoboy",
    430004: "Erro do motoboy na entrega",
    430005: "O cliente se enganou",
    430006: "Quero reembolsar só uma parte",
    430007: "Faltam informações do cliente",
    430008: "Outro motivo",
  },
} as const satisfies NinetyNineFoodAdapterCopy;
