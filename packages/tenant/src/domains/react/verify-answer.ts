/**
 * What a live row's re-verify answered (FUT-9556, FUT-9526): the host's answer
 * once it said what the verify saw, else the guess from the time the verify
 * left, and whether the TXT record stays missing after the answer is closed.
 */
import { useState } from 'react';

import type { TxtAnswer } from './txt';

/** A tap on Verificar: the last-seen time then, and whether its write has gone busy since. */
export interface Asked {
  at: string | null;
  ran: boolean;
}

/** What a settled re-verify answered, from the time it left. */
function verifyAnswer(asked: Asked | null, verifiedAt: string | null, busy: boolean, refused: boolean) {
  if (asked === null || busy) return { found: false, notFound: false };
  const found = verifiedAt !== null && verifiedAt !== asked.at;
  return { found, notFound: asked.ran && !refused && verifiedAt === asked.at };
}

/**
 * The time a not-found verify left; the TXT is missing while `verifiedAt` still
 * reads it, until a verify finds it (the host may say so with the time unchanged).
 */
export function useTxtMissing(asked: Asked | null, answer: { found: boolean; notFound: boolean }, verifiedAt: string | null) {
  const [missedAt, setMissedAt] = useState<{ at: string | null } | null>(null);
  if (answer.found && missedAt !== null) setMissedAt(null);
  if (answer.notFound && asked !== null && missedAt?.at !== asked.at) setMissedAt({ at: asked.at });
  return missedAt !== null && verifiedAt === missedAt.at;
}

/** A host answer that the record is not there: missed once, still missing, or still down for it. */
const isAbsent = (told: TxtAnswer | null): boolean =>
  told !== null && told.kind !== 'found' && told.kind !== 'unknown';

/** The row's answer: the host's once it said (null tells nothing), else the guess from the time the verify left. */
export function answerOf(
  asked: Asked | null,
  said: TxtAnswer | null | undefined,
  row: { verifiedAt: string | null; busy: boolean; refused: boolean },
) {
  const told = asked !== null && !row.busy && said !== undefined ? said : null;
  if (said !== undefined) return { told, found: told?.kind === 'found', notFound: isAbsent(told) };
  return { told, ...verifyAnswer(asked, row.verifiedAt, row.busy, row.refused) };
}
