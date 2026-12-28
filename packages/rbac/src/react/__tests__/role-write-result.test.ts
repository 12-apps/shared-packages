/**
 * FUT-8315: the one role-write mapper both role ports share. A refusal keeps
 * the server's sentence (on the name when the server put it there); a write
 * whose answer never came back (no status) throws the shared lost-answer
 * error, never a refusal the screen would offer again.
 */
import { describe, expect, it } from 'vitest';

import { roleWriteResult } from '../network-team/role-write-result';
import { RbacAnswerLostError } from '../network-team/write-result';

describe('roleWriteResult', () => {
  it('is ok on success', () => {
    expect(roleWriteResult({ ok: true, data: {} })).toEqual({ ok: true });
  });

  it('keeps a refusal’s sentence, on the name only when the server put it there', () => {
    const body = { problems: [{ path: 'name', message: 'Já existe' }] };
    expect(roleWriteResult({ ok: false, error: 'Já existe', status: 409, body })).toEqual({
      ok: false,
      message: 'Já existe',
      field: 'name',
    });
    expect(roleWriteResult({ ok: false, error: 'Recusado', status: 403 })).toEqual({ ok: false, message: 'Recusado' });
  });

  it('throws the lost answer on a write with no status, never a refusal', () => {
    expect(() => roleWriteResult({ ok: false, error: 'Sem conexão' })).toThrow(RbacAnswerLostError);
  });
});
