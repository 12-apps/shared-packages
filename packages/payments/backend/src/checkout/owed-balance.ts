/**
 * THE OWED-BALANCE ENTRY — a balance one named account owes, paid by that
 * account from a link it was sent (FUT-5559).
 *
 * ## Why it is the library's
 *
 * Every other door into a checkout pays something the CALLER put together: a
 * cart, a basket, their own share of a split bill. This one pays something
 * somebody ELSE decided the caller owes: a payment was taken back, the person
 * is no longer anywhere the host would normally reach them, and a message
 * carries a link to the amount. Three money rules hold for such a door and for
 * no other, and a host that re-derives them is the failure the package exists
 * to prevent:
 *
 *  - **Who may pay is an ACCOUNT, never a bearer.** The link is forwarded,
 *    screenshotted, read over a shoulder; holding it proves nothing. So the
 *    caller signs in, and the balance answers only to the account it is owed
 *    by. Anything else — a ref that does not exist, a balance owed by another
 *    account, one owed by nobody the entry can authenticate — is the SAME
 *    `NOT_FOUND`, so the shape of a refusal never tells anybody who owes what.
 *  - **The amount is the host's record, and it is what is charged.** Nothing
 *    the caller sends carries one (`resolve` takes a ref, not a figure), as
 *    {@link Payable} has it. The host composes the charge itself, so before it
 *    commits one it asks {@link confirmOwedCharge}: a charge that differs from
 *    the balance the verdict stated is refused (`REPRICED`), and the host
 *    rolls it back — what the debtor was shown is what they pay.
 *  - **Paid is paid.** A balance already settled — by this link, or at a
 *    counter in person — refuses a second payment, and one the host closed
 *    (written off, taken back) refuses any. An attempt raised and not yet
 *    settled is not a reason to raise another: the verdict says it is in
 *    flight, and the host resumes it.
 *
 * ## What it is not
 *
 * Not an order, a basket or a split. WHAT the balance is made of, and how it
 * is priced, is the host's in full — `load` answers it. The library never
 * reads `ref` beyond handing it back.
 *
 * Pure decision over one port; no I/O of its own.
 */

/** A balance one account owes, as the host's record states it. */
export interface OwedBalance {
  /** Opaque host handle, handed back untouched. */
  ref: string;
  /**
   * The account the balance is owed by. `null` when it is owed by nobody the
   * entry can authenticate (a guest with no account): nobody can pay it here.
   */
  debtorAccountId: string | null;
  /** Authoritative, in cents, read server-side: what is still owed now. */
  amountCents: number;
  /**
   * `OPEN` may be paid. `SETTLED`: nothing is owed any more (paid here or in
   * person). `CLOSED`: the host ended it without a payment (written off, taken
   * back): not the debtor's to pay any more.
   */
  state: 'OPEN' | 'SETTLED' | 'CLOSED';
  /** An attempt the debtor already raised and that has not settled: resumed, never doubled. */
  inFlight?: boolean;
}

/** The host's half: who the caller is, and the balance a ref names. */
export interface OwedBalancePort<Caller> {
  /** The caller's account, or `null` when they are not signed in. */
  accountOf(caller: Caller): string | null;
  /** The balance `ref` names, or `null` when there is none. Asked only for a signed-in caller. */
  load(ref: string, accountId: string): Promise<OwedBalance | null>;
}

/** Why a caller may not pay a balance through this entry. */
export type OwedBalanceRefusal = 'SIGN_IN' | 'NOT_FOUND' | 'ALREADY_PAID' | 'CLOSED' | 'REPRICED';

/** The entry's answer: the balance to charge, or the refusal and its HTTP status. */
export type OwedBalanceVerdict =
  | { ok: true; balance: OwedBalance; inFlight: boolean }
  | { ok: false; refusal: OwedBalanceRefusal; status: 401 | 404 | 409 };

const STATUS: Readonly<Record<OwedBalanceRefusal, 401 | 404 | 409>> = {
  SIGN_IN: 401,
  NOT_FOUND: 404,
  ALREADY_PAID: 409,
  CLOSED: 409,
  REPRICED: 409,
};

/** The HTTP status a refusal answers with: 401 asks for a sign-in, 404 hides, 409 is final. */
export function owedBalanceStatus(refusal: OwedBalanceRefusal): 401 | 404 | 409 {
  return STATUS[refusal];
}

const refuse = (refusal: OwedBalanceRefusal): OwedBalanceVerdict => ({ ok: false, refusal, status: STATUS[refusal] });

/** The verdict over a balance already loaded for `accountId`: the module header's rules, in order. */
export function judgeOwedBalance(balance: OwedBalance | null, accountId: string): OwedBalanceVerdict {
  // One answer for "no such balance", "not yours" and "owed by nobody with an account".
  if (balance === null || balance.debtorAccountId === null || balance.debtorAccountId !== accountId) return refuse('NOT_FOUND');
  if (balance.state === 'CLOSED') return refuse('CLOSED');
  if (balance.state === 'SETTLED') return refuse('ALREADY_PAID');
  const inFlight = balance.inFlight === true;
  // Nothing left to charge and nothing to resume: it was paid between the host's reads.
  if (balance.amountCents <= 0 && !inFlight) return refuse('ALREADY_PAID');
  return { ok: true, balance, inFlight };
}

/**
 * The charge the host composed for an admitted balance, judged before it is
 * committed: it must be exactly the amount the verdict stated (the figure the
 * debtor was shown). Anything else is `REPRICED` (409): the host rolls the
 * charge back and the debtor reads the balance again. A resumed attempt is not
 * judged here — it is the attempt already raised.
 */
export function confirmOwedCharge(balance: OwedBalance, chargedCents: number): { ok: true } | { ok: false; refusal: 'REPRICED'; status: 409 } {
  if (Number.isInteger(chargedCents) && chargedCents === balance.amountCents) return { ok: true };
  return { ok: false, refusal: 'REPRICED', status: 409 };
}

/** The entry a host mounts behind its link: `resolve(caller, ref)` before it charges anything. */
export interface OwedBalanceEntry<Caller> {
  resolve(caller: Caller, ref: string): Promise<OwedBalanceVerdict>;
}

/**
 * Build the entry over the host's port. `resolve` asks for a sign-in before it
 * reads anything, so an anonymous caller learns nothing about the ref.
 */
export function createOwedBalanceEntry<Caller>(port: OwedBalancePort<Caller>): OwedBalanceEntry<Caller> {
  return {
    async resolve(caller, ref) {
      const accountId = port.accountOf(caller);
      if (accountId === null || accountId === '') return refuse('SIGN_IN');
      if (ref.trim() === '') return refuse('NOT_FOUND');
      return judgeOwedBalance(await port.load(ref, accountId), accountId);
    },
  };
}
