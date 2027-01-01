/**
 * What a live row's re-verify answered (FUT-9556, FUT-9526): the host's answer
 * once it said what the verify saw, else the guess from the time the verify
 * left, whether the TXT record stays missing after the answer is closed, and
 * when the host's answer is over (FUT-9769).
 */
import { useRef, useState } from 'react';

import type { TxtPresence } from '../port';
import type { TenantDomainItem } from './context';
import { sameTxtRow, txtAnswerOf, txtRowOf, txtRowTold, type TxtAnswer, type TxtRow } from './txt';

/** A tap on Verificar: the last-seen time then, and whether its write has gone busy since. */
interface Asked {
  at: string | null;
  ran: boolean;
}

/** The host's answer, the row at its tap, and the row it speaks of once the row has been that. */
interface Said {
  answer: TxtAnswer;
  tap: TxtRow;
  holds: TxtRow | null;
}

/**
 * What the host said the verify saw: undefined until it says, null for nothing
 * to tell. It is true only while the row agrees with it (FUT-9769): once the
 * row has been the one the answer speaks of and then moves on by itself, the
 * answer is over (`over`), which ends the ask, so it never comes back and no
 * guess takes its place. An answer that lands before the row it leads to (a
 * slow re-read, a live event) is told meanwhile, and waits for it while the row
 * is still the tapped one: a row that goes elsewhere ends it too.
 */
function useSaid(row: TxtRow) {
  const [said, setSaid] = useState<Said | null | undefined>(undefined);
  const holds = said ? (said.holds ?? txtRowTold(said.answer, said.tap, row)) : null;
  if (said && said.holds !== holds) setSaid({ ...said, holds });
  return {
    said: said && said.answer,
    over: holds !== null && !sameTxtRow(holds, row),
    /** The host's answer, read against this render's row: the one that was tapped. */
    say: (txt: TxtPresence | null) =>
      setSaid(txt === null ? null : { answer: txtAnswerOf(txt, row), tap: row, holds: null }),
    /** A new ask: nothing said yet. */
    unsay: () => setSaid(undefined),
  };
}

/** The focus an answer went away with: `closed` by the person, `ended` by itself under it, or none to give back. */
export type FocusBack = 'closed' | 'ended' | null;

/** What a settled re-verify answered, from the time it left. */
function verifyAnswer(asked: Asked | null, verifiedAt: string | null, busy: boolean, refused: boolean) {
  if (asked === null || busy) return { found: false, notFound: false };
  const found = verifiedAt !== null && verifiedAt !== asked.at;
  return { found, notFound: asked.ran && !refused && verifiedAt === asked.at };
}

/**
 * The time a not-found verify left; the TXT is missing while `verifiedAt` still
 * reads it, until a verify finds it (the host may say so with the time
 * unchanged), or the host's answer is over (`over`).
 */
function useTxtMissing(
  asked: Asked | null,
  answer: { found: boolean; notFound: boolean; over: boolean },
  verifiedAt: string | null,
) {
  const [missedAt, setMissedAt] = useState<{ at: string | null } | null>(null);
  if ((answer.found || answer.over) && missedAt !== null) setMissedAt(null);
  if (answer.notFound && asked !== null && missedAt?.at !== asked.at) setMissedAt({ at: asked.at });
  return missedAt !== null && verifiedAt === missedAt.at;
}

/** A host answer that the record is not there: missed once, still missing, or still down for it. */
const isAbsent = (told: TxtAnswer | null): boolean =>
  told !== null && told.kind !== 'found' && told.kind !== 'unknown';

/** The row's answer: the host's once it said (null tells nothing), else the guess from the time the verify left. */
function answerOf(
  asked: Asked | null,
  said: TxtAnswer | null | undefined,
  row: { verifiedAt: string | null; busy: boolean; refused: boolean },
) {
  const told = asked !== null && !row.busy && said !== undefined ? said : null;
  if (said !== undefined) return { told, found: told?.kind === 'found', notFound: isAbsent(told) };
  return { told, ...verifyAnswer(asked, row.verifiedAt, row.busy, row.refused) };
}

/** What the host's `settled` hands back once the verify's re-read is in: what it saw of the TXT record, or null for nothing to tell. */
export type TenantDomainVerifyAnswer = { txt: TxtPresence } | null;

/**
 * Did the re-verify this row asked for find the TXT record? A host that says
 * what the verify saw (`settled`, FUT-9526) is answered with it, read against
 * the row as it was at the tap: the host's answer wins over the row's guess,
 * and null tells nothing of the row's own. It is told only while the row agrees
 * with it, and ends whole once the row moves on by itself (`useSaid`).
 *
 * Without it: only a successful verify writes `verifiedAt`, so a time newer
 * than the one at the tap says so;
 * a verify that did not see it leaves the time as it was. That is a not-found
 * answer (FUT-9556) once the write went busy after the tap and settled with no
 * refusal of the verify itself (`refused`): a tap that never ran, or one the
 * host refused, claims nothing, also once its refusal is closed (the refusal
 * ends the ask). Another write of the row being refused leaves the answer as it
 * is.
 *
 * `missing` outlives the answer's close: the TXT check stays a warning while
 * `verifiedAt` is still the time that verify left, until a later one moves it.
 */
export function useReVerifyFound(domain: TenantDomainItem, busy: boolean, refused: boolean) {
  const [asked, setAsked] = useState<Asked | null>(null);
  const { said, over, say, unsay } = useSaid(txtRowOf(domain));
  const focusBack = useRef<FocusBack>(null);
  /** Each ask's turn: a `settled` from an earlier tap is not this one's answer. */
  const turn = useRef(0);
  if (asked !== null && busy && !asked.ran) setAsked({ ...asked, ran: true });
  // A refusal for the verify that ran ends the ask: it claims nothing, found or
  // not, once the refusal is closed either.
  if (asked?.ran === true && !busy && refused) setAsked(null);
  if (over && asked !== null) setAsked(null);
  const { told, found, notFound } = answerOf(asked, said, { verifiedAt: domain.verifiedAt, busy, refused });
  const missing = useTxtMissing(asked, { found, notFound, over }, domain.verifiedAt);
  return {
    found,
    notFound,
    missing,
    /** The host's answer, once in and the row no longer busy. */
    told,
    /** Asks again; what it returns is the write's `settled`, which reads the answer against the row now. */
    ask: () => {
      const mine = ++turn.current;
      setAsked({ at: domain.verifiedAt, ran: false });
      unsay();
      return (answer: TenantDomainVerifyAnswer) => {
        if (mine === turn.current) say(answer === null ? null : answer.txt);
      };
    },
    /** The ask is over, told no more; what was said is still read, so a missing record ends with its count. */
    close: () => setAsked(null),
    /** Set by a close the person made, or that went away under the focus; Verificar takes it back. */
    focusBack,
    handBack: () => {
      focusBack.current = 'closed';
    },
  };
}
