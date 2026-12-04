import type { CustomerFieldKey, PaymentMethodKind } from '../core/types';

/**
 * EVERY buyer-facing sentence the checkout can produce, as a port (FUT-740).
 *
 * The library decides WHICH code fires, at what status, and in what order —
 * those are the money-safety rules, and they stay here. The WORDS are the
 * host's, because baking pt-BR product copy into a published package makes it
 * unportable to any host that is not this one storefront, and because a
 * sentence is a product decision a library has no standing to make.
 *
 * What the library still enforces through this seam is exactly what the copy
 * exists for: an exhausted chain gets ONE honest sentence and never the last
 * provider's words; an unresolved charge is worded so it cannot invite a second
 * payment. A host can change the wording; it cannot change which of those two
 * situations it is being asked to word.
 *
 * THE pt-BR TABLE THAT USED TO SIT BELOW THIS INTERFACE IS GONE, and the
 * docstring above is why. It shipped one storefront's sentences verbatim —
 * its own header said so — inside the package every other adopter installs.
 * Nothing in here ever read it, so it cost nothing to remove and bought
 * nothing while it stayed: an export whose only effect was handing a second
 * host a first host's product voice. Copy is the HOST's, entire; the port
 * above is how it arrives, and there is now no way to skip supplying it.
 */
export interface CheckoutCopy {
  /** No provider is connected — the merchant cannot take payment at all. */
  notConfigured: string;
  /**
   * The whole chain refused. NAMED BY METHOD, never by "payment methods": in a
   * storefront that phrase is the buyer's word for the tiles in the picker, so
   * "none of this store's payment methods worked" told a shopper whose CARD
   * charge exhausted the chain that PIX would not work either — and a chain can
   * exhaust on CARD purely because no instrument was minted for its tail while
   * every provider in it still charges PIX fine.
   */
  chainExhausted(method: PaymentMethodKind): string;
  /**
   * A charge NOBODY can confirm yet. Must not invite a second payment — some
   * provider may be holding the money — and must not promise something the
   * screen does not do.
   */
  unresolvedCharge: string;
  /** The charge that came back is not this attempt's; nothing was recorded. */
  chargeMismatch: string;
  /** A saved instrument this merchant/provider pair cannot charge (FUT-697). */
  instrumentNotUsableHere: string;
  /** No payable under that handle — or not this caller's. Indistinguishable. */
  payableNotFound: string;
  /** One or more buyer fields are absent (FUT-595). */
  buyerFieldMissing(fields: readonly CustomerFieldKey[]): string;
  /** A buyer field is present but the provider will not accept it. */
  buyerFieldInvalid(field: CustomerFieldKey): string;
  /**
   * A VALID alphanumeric CNPJ for a payment whose provider documents a CNPJ of
   * digits only (FUT-590, Stripe's boleto): "Este pagamento ainda não aceita
   * CNPJ com letras." Never {@link buyerFieldInvalid} — the document is valid,
   * and saying otherwise sends the buyer to re-type a correct one.
   */
  taxIdLettersUnsupported: string;
  /**
   * The `field` value the CLIENT highlights for a buyer field — the wire name,
   * which is a host/client contract rather than a library one (`taxId` is
   * `cpf` in a Brazilian storefront).
   */
  fieldNameOf(field: CustomerFieldKey): string;
  /** Nothing more specific applies. Never a provider's own sentence. */
  genericProviderRefusal: string;
  /**
   * A card the provider refused with a CLASSIFIED reason that was thrown, not
   * returned (FUT-6219): said beside the card, never as the provider's failure,
   * and without inviting a blind retry. The reason itself rides on the body's
   * `declineReason`. Omitted, `genericProviderRefusal` is used.
   */
  cardRefused?: string;
}
