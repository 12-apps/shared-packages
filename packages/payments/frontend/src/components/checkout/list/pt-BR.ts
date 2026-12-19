import type { PaymentListCopy } from "./types";

/**
 * The article a provider's name takes in a pt-BR sentence — "o PagBank", "a
 * InfinitePay". The names are the chain's own `displayName`s; one this table
 * has never seen reads as a company ("a empresa"), which is the safer default.
 */
const MASCULINE = new Set(["PagBank", "PagSeguro", "Stripe", "Itaú", "Mercado Pago"]);

function the(provider: string): string {
  return `${MASCULINE.has(provider) ? "o" : "a"} ${provider}`;
}

/** "da InfinitePay" / "do PagBank". */
function of(provider: string): string {
  return `${MASCULINE.has(provider) ? "do" : "da"} ${provider}`;
}

/** The one-list Pagamento step's words, pt-BR (FUT-3591, FUT-3592). */
export const PT_BR_PAYMENT_LIST_COPY: PaymentListCopy = {
  title: "Como você quer pagar?",
  onlineHeading: "Pagar agora, pelo app",
  doorHeading: "Pagar na entrega",
  pix: { label: "Pix", hint: "Gera o código para copiar e colar" },
  card: {
    label: "Cartão de crédito",
    hintSaved: (card) => `${card} ou outro cartão`,
    hintNew: "Digite os dados do cartão",
  },
  debit: {
    label: "Cartão de débito",
    hint: "O banco pode pedir confirmação no app",
    notSupported: "Esse cartão não pode ser usado no débito aqui. Tente no crédito ou no Pix.",
    refused: "O banco não confirmou o pagamento no débito. Tente outro cartão ou o Pix.",
    failed: "O banco não confirmou o débito agora. Tente de novo.",
    address: {
      postalCode: "CEP de cobrança",
      number: "Número",
      street: "Rua",
      hint: "O banco confere o endereço do cartão",
      notFound: "Não achamos esse CEP. Confira os números.",
      missing: "Informe o CEP e o número do endereço de cobrança",
    },
  },
  googlePay: { label: "Google Pay", hint: "Com o cartão salvo no seu Google" },
  wallets: {
    heading: "Pagamento rápido",
    googlePay: "Pagar com Google Pay",
    applePay: "Pagar com Apple Pay",
    or: "ou escolha como pagar",
    waitsForCpf: (wallet) => `O ${wallet} espera o seu CPF ou CNPJ, logo abaixo.`,
  },
  handOff: {
    label: "Pix ou cartão",
    hint: (provider) =>
      provider ? `Você paga na página ${of(provider)} e volta` : "Você paga na página de pagamento e volta",
  },
  savedCard: (brand, last4) => `${brand ?? "Cartão"} ${last4}`,
  otherCard: "Outro cartão",
  buyer: {
    cpf: "CPF ou CNPJ",
    phone: "Celular",
    name: "Nome",
    email: "E-mail",
    why: (provider) => (provider ? `(${the(provider)} pede para pagar pelo app)` : "(pedido para pagar pelo app)"),
    cpfHint: (provider) => (provider ? `${the(provider)} pede para pagar pelo app` : "pedido para pagar pelo app"),
    taxIdPlaceholder: "CPF ou CNPJ",
    keepSavedCpf: "Manter o documento salvo",
    lettersKeyboard: "Seu CNPJ tem letras? Usar teclado com letras",
    numbersKeyboard: "Voltar ao teclado de números",
    cpfIncomplete: "O CPF tem 11 dígitos, e o CNPJ, 14.",
    phoneIncomplete: "O celular precisa de DDD e 9 dígitos.",
  },
  reasons: {
    choose: "Escolha como pagar.",
    cpf: "Digite seu CPF ou CNPJ para pagar pelo app.",
    phone: "Digite seu celular para pagar pelo app.",
    details: "Preencha seus dados para pagar pelo app.",
    chooseCard: "Escolha o cartão.",
    cardDetails: "Preencha os dados do cartão.",
    anotherCard: (pix) => (pix ? "Escolha outro cartão ou Pix." : "Escolha outro cartão."),
    repricing: "Atualizando o valor…",
    walletCpf: (wallet) => `Digite seu CPF ou CNPJ para pagar com ${wallet}.`,
  },
  actions: {
    choose: "Escolha como pagar",
    card: "Pagar",
    pix: "Gerar Pix",
    googlePay: "Pagar com Google Pay",
    covered: "Pagar com saldo",
    handOff: (provider) => (provider ? `Ir para ${the(provider)}` : "Ir para o pagamento"),
  },
  payer: (name, document) => `Pagando como ${name} · ${document ?? "CPF"} ✓`,
  payerChange: "Alterar",
  charging: (total, card) => `Pagando ${total} no ${card ?? "cartão informado"}…`,
  chargingCovered: "Confirmando o pedido, pago com o seu saldo…",
  amountDue: "A pagar",
  amounts: {
    less: (amount) => `${amount} a menos`,
    upTo: (amount) => `até ${amount}`,
    due: "A pagar",
    dueAtDoor: "A pagar na entrega",
  },
  cancel: "Cancelar",
  pixFace: {
    title: (total) => `Pague ${total} com Pix`,
    howToPay: (storeConfirms) =>
      "Copie e cole no app do seu banco, em **Pix Copia e Cola**." + (storeConfirms ? "" : " A confirmação é automática."),
    expiresIn: (clock) => `expira em ${clock}`,
    lastMinutes: "Menos de 2 minutos. Se expirar, é só gerar outro — nada é cobrado.",
    lastMinutesByStore: "Menos de 2 minutos. Se você já pagou, não pague de novo — a loja confirma.",
    showQr: "Mostrar QR code (para outro aparelho)",
    hideQr: "Ocultar QR code",
    qrCaption: "Para pagar de outro celular: no app do banco, Pix › Ler QR code.",
    changeMethod: "Trocar a forma de pagamento",
    copyCode: "Copiar código Pix",
    waiting: "Aguardando o pagamento do Pix…",
  },
  handOffWaiting: (provider) => (provider ? `Aguardando ${the(provider)}…` : "Aguardando o pagamento…"),
};
