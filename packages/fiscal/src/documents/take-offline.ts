/**
 * `takeOffline`: a caller that read a note still waiting online (a counter
 * whose paper cannot wait any longer) sends THAT note to contingency. `issue`
 * works by sale and may number an online document when the sale has no live
 * one; this works by document and never does.
 */

import { FiscalDocumentError } from "./errors";
import { type Deps, issuingProfile, requireDocument } from "./service-profile";
import { canGoOffline, isWaiting, replaceOffline, signPending } from "./steps";
import type { FiscalDocument } from "./types";

/**
 * Take ONE online NFC-e offline, now: the document `documentId` names, only
 * while it still waits (PENDING or SUBMITTED, no protocol) at a point with a
 * contingency series. The answer is its contingency note. Any other document
 * is answered as it is — and so is one that moved during the call, read again.
 * It never numbers an online document, and it is an order, not a deadline: the
 * note's age is not looked at.
 */
export async function takeOffline(deps: Deps, input: { readonly ownerId: string; readonly documentId: string }): Promise<FiscalDocument> {
  const { ctx } = deps;
  const document = await requireDocument(deps, input.ownerId, input.documentId);
  if (!isWaiting(document)) return document;
  const point = await ctx.requirePoint(document.ownerId, document.issuingPointId);
  if (!canGoOffline(document, point)) return document;
  const profile = await issuingProfile(deps, document.ownerId);
  const signing = await ctx.material(profile);
  let offline: FiscalDocument;
  try {
    offline = await replaceOffline(ctx, document, profile, point);
  } catch (error) {
    // Lost the race: SEFAZ answered, or another call took it offline. Signing is outside: a CONFLICT there is thrown.
    if (error instanceof FiscalDocumentError && error.code === "CONFLICT") return requireDocument(deps, input.ownerId, input.documentId);
    throw error;
  }
  return signPending(ctx, offline, profile, signing);
}
