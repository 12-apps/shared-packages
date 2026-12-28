/**
 * `takeOffline`: a caller that read a note still waiting online (a counter
 * whose paper cannot wait any longer) sends THAT note to contingency. `issue`
 * works by sale and may number an online document when the sale has no live
 * one; this works by document and never does.
 */

import { FiscalDocumentError } from "./errors";
import type { EmitterProfile, IssuingPoint } from "./profile";
import { type Deps, issuingProfile, requireDocument } from "./service-profile";
import { canGoOffline, isWaiting, replaceOffline, signPending } from "./steps";
import type { FiscalDocument } from "./types";

/** How many times the replace is tried. A note moves once or twice while it waits (sent, unanswered); past this it is thrown. */
const REPLACE_TRIES = 3;

/**
 * Take ONE online NFC-e offline, now: the document `documentId` names, only
 * while it still waits (PENDING or SUBMITTED, no protocol) at a point with a
 * contingency series. The answer is its contingency note. Any other document
 * is answered as it is. One that moves during the call is read again: answered
 * if it stopped waiting, replaced as it now is if it still waits, and a
 * `CONFLICT` if it keeps moving. It never numbers an online document, and it is
 * an order, not a deadline: the note's age is not looked at.
 */
export async function takeOffline(deps: Deps, input: { readonly ownerId: string; readonly documentId: string }): Promise<FiscalDocument> {
  const { ctx } = deps;
  const document = await requireDocument(deps, input.ownerId, input.documentId);
  if (!isWaiting(document)) return document;
  const point = await ctx.requirePoint(document.ownerId, document.issuingPointId);
  if (!canGoOffline(document, point)) return document;
  const profile = await issuingProfile(deps, document.ownerId);
  const signing = await ctx.material(profile);
  const taken = await replaceWhileWaiting(deps, document, profile, point);
  // Signing is outside the retry: a CONFLICT there is thrown.
  return taken.replaced ? signPending(ctx, taken.document, profile, signing) : taken.document;
}

/**
 * The replace, tried again on the fresh row while the note still waits. A
 * replace that lost its compare-and-set wrote nothing and drew no number. The
 * answer is the contingency note, or the note itself once it stopped waiting.
 */
async function replaceWhileWaiting(
  deps: Deps,
  read: FiscalDocument,
  profile: EmitterProfile,
  point: IssuingPoint,
): Promise<{ readonly replaced: boolean; readonly document: FiscalDocument }> {
  let document = read;
  for (let tries = 1; ; tries += 1) {
    try {
      return { replaced: true, document: await replaceOffline(deps.ctx, document, profile, point) };
    } catch (error) {
      if (!(error instanceof FiscalDocumentError && error.code === "CONFLICT")) throw error;
      document = await requireDocument(deps, document.ownerId, document.id);
      if (!isWaiting(document)) return { replaced: false, document };
      if (tries === REPLACE_TRIES) throw error;
    }
  }
}
