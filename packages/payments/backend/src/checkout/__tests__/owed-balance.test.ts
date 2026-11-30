import { describe, expect, it, vi } from 'vitest';

import { confirmOwedCharge, createOwedBalanceEntry, judgeOwedBalance, owedBalanceStatus, type OwedBalance } from '../owed-balance';
import * as root from '../../index';

const OWED: OwedBalance = { ref: 'ref-1', debtorAccountId: 'acc-1', amountCents: 3000, state: 'OPEN' };

function entryOver(balance: OwedBalance | null) {
  const load = vi.fn(async () => balance);
  const entry = createOwedBalanceEntry<{ account: string | null }>({ accountOf: (caller) => caller.account, load });
  return { entry, load };
}

describe('createOwedBalanceEntry', () => {
  it('answers the balance to its own account, with the amount the host recorded', async () => {
    const { entry, load } = entryOver(OWED);
    await expect(entry.resolve({ account: 'acc-1' }, 'ref-1')).resolves.toEqual({ ok: true, balance: OWED, inFlight: false });
    expect(load).toHaveBeenCalledWith('ref-1', 'acc-1');
  });

  it('asks a caller with no account to sign in, before reading anything', async () => {
    const { entry, load } = entryOver(OWED);
    await expect(entry.resolve({ account: null }, 'ref-1')).resolves.toEqual({ ok: false, refusal: 'SIGN_IN', status: 401 });
    await expect(entry.resolve({ account: '' }, 'ref-1')).resolves.toMatchObject({ refusal: 'SIGN_IN' });
    expect(load).not.toHaveBeenCalled();
  });

  it('answers the same 404 for an unknown ref, another account, a guest debtor and a blank ref', async () => {
    const answers = [
      await entryOver(null).entry.resolve({ account: 'acc-1' }, 'ref-1'),
      await entryOver(OWED).entry.resolve({ account: 'acc-2' }, 'ref-1'),
      await entryOver({ ...OWED, debtorAccountId: null }).entry.resolve({ account: 'acc-1' }, 'ref-1'),
      await entryOver(OWED).entry.resolve({ account: 'acc-1' }, '  '),
    ];
    for (const answer of answers) expect(answer).toEqual({ ok: false, refusal: 'NOT_FOUND', status: 404 });
  });
});

describe('judgeOwedBalance', () => {
  it('refuses a second payment of a settled balance', () => {
    expect(judgeOwedBalance({ ...OWED, state: 'SETTLED' }, 'acc-1')).toEqual({ ok: false, refusal: 'ALREADY_PAID', status: 409 });
  });

  it('refuses a balance the host closed without a payment', () => {
    expect(judgeOwedBalance({ ...OWED, state: 'CLOSED' }, 'acc-1')).toEqual({ ok: false, refusal: 'CLOSED', status: 409 });
  });

  it('reads an open balance with nothing left and nothing in flight as already paid', () => {
    expect(judgeOwedBalance({ ...OWED, amountCents: 0 }, 'acc-1')).toMatchObject({ refusal: 'ALREADY_PAID' });
  });

  it('answers an attempt in flight as one to resume, never a reason to refuse', () => {
    expect(judgeOwedBalance({ ...OWED, amountCents: 0, inFlight: true }, 'acc-1')).toMatchObject({ ok: true, inFlight: true });
  });

  it('maps every refusal to its status', () => {
    expect([owedBalanceStatus('SIGN_IN'), owedBalanceStatus('NOT_FOUND'), owedBalanceStatus('ALREADY_PAID'), owedBalanceStatus('CLOSED'), owedBalanceStatus('REPRICED')]).toEqual([401, 404, 409, 409, 409]);
  });
});

describe('confirmOwedCharge', () => {
  it('admits a charge of exactly the balance the verdict stated', () => {
    expect(confirmOwedCharge(OWED, OWED.amountCents)).toEqual({ ok: true });
  });

  it('refuses a charge the host composed at another figure: what was shown is what is paid', () => {
    expect(confirmOwedCharge(OWED, OWED.amountCents - 300)).toEqual({ ok: false, refusal: 'REPRICED', status: 409 });
    expect(confirmOwedCharge(OWED, OWED.amountCents + 0.5)).toEqual({ ok: false, refusal: 'REPRICED', status: 409 });
  });
});

describe('the package root', () => {
  it('exports the entry', () => {
    expect(typeof root.createOwedBalanceEntry).toBe('function');
    expect(typeof root.judgeOwedBalance).toBe('function');
    expect(typeof root.confirmOwedCharge).toBe('function');
  });
});
