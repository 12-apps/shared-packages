/**
 * `giveUpContingency` (FUT-9466): the act that closes a rejected contingency
 * NFC-e as ABANDONED instead of resending it. Bound in `createFiscalDocuments`.
 */

import { FiscalDocumentError } from "./errors";
import { type Deps, requireDocument } from "./service-profile";
import type { FiscalDocument } from "./types";

/**
 * The store gives up a contingency NFC-e SEFAZ rejected, instead of correcting
 * and resending it (FUT-9466): it becomes ABANDONED, final and no longer the
 * subject's live document, so the sale may be issued again. Its number is
 * never voided (the buyer holds its DANFE), and the block counts it as used.
 * Idempotent: an ABANDONED document is answered as it is, with no new event.
 * Anything else — an online rejection among them — is TRANSITION_REFUSED.
 */
export async function giveUpContingency(deps: Deps, input: { ownerId: string; documentId: string }): Promise<FiscalDocument> {
  const document = await requireDocument(deps, input.ownerId, input.documentId);
  if (document.status === "ABANDONED") return document;
  if (document.status !== "REJECTED" || document.seriesKind !== "CONTINGENCY") {
    throw new FiscalDocumentError("TRANSITION_REFUSED", `document ${document.id} is not a rejected contingency NFC-e.`);
  }
  try {
    return await deps.ctx.advance(document, { kind: "GIVE_UP" });
  } catch (error) {
    // A concurrent give-up won the write (a CONFLICT here): answer its result, still one event.
    const now = await requireDocument(deps, input.ownerId, input.documentId);
    if (now.status === "ABANDONED") return now;
    throw error;
  }
}
