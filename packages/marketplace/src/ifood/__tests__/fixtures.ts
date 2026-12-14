/**
 * A PLACED payload in the shape iFood's order-details guide documents for the
 * money of an order: `total.subTotal`, `total.deliveryFee`, `total.orderAmount`
 * and `benefits[]` with each sponsor's share in `sponsorshipValues[]`.
 *
 * ESTIMATED: these field names are not in any recorded payload of this repo.
 * They follow iFood's Order API guide "Detalhes do pedido" (developer portal)
 * and must be confirmed against a real order before a host relies on them.
 */
export function ifoodPlacedWithMoney() {
  return {
    id: "evt-money",
    code: "PLC",
    merchantId: "merch-1",
    orderId: "ord-money",
    order: {
      displayId: "7100",
      createdAt: "2026-11-20T18:00:00.000Z",
      orderType: "DELIVERY",
      delivery: { deliveredBy: "IFOOD", deliveryAddress: { streetName: "Rua Frota", streetNumber: "9", neighborhood: "Centro" } },
      items: [{ externalCode: "SKU-1", name: "Burger", quantity: 2, unitPrice: 25 }],
      total: { subTotal: 50, deliveryFee: 6.5, benefits: 8, orderAmount: 48.5 },
      benefits: [
        {
          value: 5,
          target: "CART",
          sponsorshipValues: [
            { name: "IFOOD", value: 3, description: "Cupom de boas-vindas" },
            { name: "MERCHANT", value: 2, description: "Cupom de boas-vindas" },
          ],
        },
        { value: 3, target: "DELIVERY_FEE", sponsorshipValues: [{ name: "EXTERNAL", value: 3 }] },
        { value: 1.5, target: "CART" },
        { value: 0, target: "CART", sponsorshipValues: [{ name: "IFOOD", value: 0 }] },
      ],
    },
  };
}

/** The merchant and order of the FUT-5800 fixtures: invented ids, no real data. */
export const IFOOD_MERCHANT = "6b487a27-c4fc-4f26-b05e-3967c2331882";
export const IFOOD_ORDER_ID = "a1b2c3d4-0000-4000-8000-000000005800";

/**
 * A PLACED as iFood delivers it: the order id and nothing of the order. The
 * shape the Events guide documents and the sandbox delivered on 2026-11-27
 * (`{ id, code, fullCode, orderId, merchantId, createdAt }`).
 */
export function ifoodPlacedById() {
  return {
    id: "evt-plc-1",
    code: "PLC",
    fullCode: "PLACED",
    orderId: IFOOD_ORDER_ID,
    merchantId: IFOOD_MERCHANT,
    createdAt: "2026-11-27T18:00:00.000Z",
  };
}

/**
 * The order `GET /order/v1.0/orders/{id}` answers, in the shape iFood's
 * order-details guide ("Detalhes do pedido") documents:
 * money in reais, `total`, `payments.methods[]`, `items[].options[]`,
 * `delivery.deliveryAddress`. Invented values.
 */
export function ifoodDocumentedOrder() {
  return {
    id: IFOOD_ORDER_ID,
    displayId: "8321",
    orderType: "DELIVERY",
    orderTiming: "IMMEDIATE",
    salesChannel: "IFOOD",
    category: "FOOD",
    createdAt: "2026-11-27T18:00:00.000Z",
    preparationStartDateTime: "2026-11-27T18:00:00.000Z",
    isTest: true,
    merchant: { id: IFOOD_MERCHANT, name: "Loja Teste" },
    customer: {
      id: "cust-doc-1",
      name: "Cliente Teste",
      documentNumber: null,
      ordersCountOnMerchant: 1,
      segmentation: "NEW",
      phone: { number: "0800 000 0000", localizer: "12345678", localizerExpiration: "2026-11-27T21:00:00.000Z" },
    },
    items: [
      {
        index: 1,
        id: "item-1",
        uniqueId: "u-item-1",
        name: "Pizza grande",
        externalCode: "PIZZA-G",
        unit: "UNIT",
        quantity: 1,
        unitPrice: 45.9,
        optionsPrice: 0,
        totalPrice: 45.9,
        price: 45.9,
        observations: "Sem cebola",
        options: [
          { index: 1, id: "opt-1", name: "Mussarela", externalCode: "SAB-MUS", unit: "UNIT", quantity: 1, unitPrice: 0, addition: 0, price: 0, groupName: "Sabor" },
        ],
      },
      {
        index: 2,
        id: "item-2",
        uniqueId: "u-item-2",
        name: "Refrigerante lata",
        externalCode: "REFRI-LATA",
        unit: "UNIT",
        quantity: 2,
        unitPrice: 6,
        optionsPrice: 0,
        totalPrice: 12,
        price: 12,
      },
    ],
    benefits: [],
    total: { subTotal: 57.9, deliveryFee: 5, benefits: 0, additionalFees: 0, orderAmount: 62.9 },
    payments: {
      prepaid: 62.9,
      pending: 0,
      methods: [{ value: 62.9, currency: "BRL", method: "CREDIT", type: "ONLINE", prepaid: true, card: { brand: "VISA" } }],
    },
    delivery: {
      mode: "DEFAULT",
      deliveredBy: "MERCHANT",
      deliveryDateTime: "2026-11-27T18:45:00.000Z",
      observations: null,
      deliveryAddress: {
        streetName: "Rua Exemplo",
        streetNumber: "100",
        formattedAddress: "Rua Exemplo, 100",
        neighborhood: "Centro",
        complement: "Apto 1",
        reference: "Portão azul",
        postalCode: "01001-000",
        city: "São Paulo",
        state: "SP",
        country: "BR",
        coordinates: { latitude: -23.55, longitude: -46.63 },
      },
    },
  };
}

/**
 * FUT-5803: an order with complementos, in the shape iFood's order-details
 * guide ("Detalhes do pedido") documents:
 * each item's `unitPrice`, `price` (unitPrice × quantity), `optionsPrice`
 * (the sum of its options' `price`) and `totalPrice` (price + optionsPrice);
 * each option's `name`, `groupName`, `quantity`, `unitPrice` and `price`.
 * Money in reais; invented values that add up the way the guide says they do:
 * Σ totalPrice = `total.subTotal`, and subTotal + deliveryFee + additionalFees
 * − benefits = `total.orderAmount` = Σ `payments.methods[].value`.
 */
export function ifoodOrderWithOptions() {
  return {
    ...ifoodDocumentedOrder(),
    displayId: "5803",
    customer: {
      id: "cust-5803",
      name: "Cliente Complementos",
      documentNumber: null,
      phone: { number: "0800 000 0000", localizer: "87654321", localizerExpiration: "2026-11-27T21:00:00.000Z" },
    },
    items: [
      {
        index: 1,
        id: "item-1",
        uniqueId: "u-item-1",
        name: "Pizza grande",
        externalCode: "PIZZA-G",
        unit: "UNIT",
        quantity: 1,
        unitPrice: 45,
        price: 45,
        optionsPrice: 12,
        totalPrice: 57,
        observations: null,
        options: [
          { index: 1, id: "opt-1", name: "Borda recheada", externalCode: "BORDA-CAT", groupName: "Borda", unit: "UNIT", quantity: 1, unitPrice: 8, addition: 0, price: 8 },
          { index: 2, id: "opt-2", name: "Bacon extra", externalCode: "ADD-BACON", groupName: "Adicionais", unit: "UNIT", quantity: 2, unitPrice: 2, addition: 0, price: 4 },
          { index: 3, id: "opt-3", name: "Sem cebola", externalCode: "SEM-CEBOLA", groupName: "Retirar", unit: "UNIT", quantity: 1, unitPrice: 0, addition: 0, price: 0 },
        ],
      },
      {
        index: 2,
        id: "item-2",
        uniqueId: "u-item-2",
        name: "Refrigerante lata",
        externalCode: "REFRI-LATA",
        unit: "UNIT",
        quantity: 2,
        unitPrice: 6,
        price: 12,
        optionsPrice: 0,
        totalPrice: 12,
      },
    ],
    benefits: [],
    total: { subTotal: 69, deliveryFee: 5, benefits: 0, additionalFees: 0, orderAmount: 74 },
    payments: {
      prepaid: 74,
      pending: 0,
      methods: [{ value: 74, currency: "BRL", method: "CREDIT", type: "ONLINE", prepaid: true, card: { brand: "MASTERCARD" } }],
    },
  };
}

/**
 * FUT-6944: the order iFood serves for a Sob Demanda (Shipping) call the store
 * made for its own pedido, in the shape measured on QA 2026-12-13 (PAL-51):
 * `salesChannel: "POS"`, `orderType: "OFF_PLATFORM"`, delivered by iFood's
 * fleet, prepaid. It is the integrator's own courier order, never an iFood
 * sale. Ids are the fixtures'; the other values are the measured ones.
 */
export function ifoodOffPlatformOrder() {
  return {
    id: IFOOD_ORDER_ID,
    displayId: "6945",
    orderType: "OFF_PLATFORM",
    salesChannel: "POS",
    category: "FOOD",
    createdAt: "2026-12-13T19:25:34.855Z",
    merchant: { id: IFOOD_MERCHANT, name: "Teste" },
    customer: { name: "Maria", phone: { number: "11987654321" } },
    delivery: {
      mode: "DEFAULT",
      deliveredBy: "IFOOD",
      deliveryAddress: { streetName: "Rua TESTE", coordinates: { latitude: -23.5, longitude: -46.6 } },
    },
    items: [{ id: "446ed7cd-5dc5-48ec-8e54-d6022ffa4e67", externalCode: "fut6945-ref", name: "X", quantity: 1, unitPrice: 7, totalPrice: 7, price: 7 }],
    total: { subTotal: 7, deliveryFee: 0, orderAmount: 7 },
    payments: { prepaid: 7, pending: 0, methods: [{ value: 7, type: "ONLINE", method: "CREDIT" }] },
    additionalInfo: { metadata: { callKey: "run-1:1" } },
  };
}
