import type { RbacRefusal, RbacResult } from '../transport';

/**
 * A write whose answer never came back (FUT-8315): the transport resolved a
 * failure with no `status`, so the server may or may not have applied it.
 * The screens catch a thrown write as the lost answer (its own sentence, and
 * a re-read), never as a refusal, so a send that did reach the server is
 * never offered again as if it had been refused.
 */
export class RbacAnswerLostError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RbacAnswerLostError';
  }
}

/**
 * The ONE mapping from a transport result to a port's write result, for every
 * HTTP port in the package: success is `{ ok: true }`, a refusal the server
 * answered goes through `refused`, and a failure with no answer throws
 * {@link RbacAnswerLostError}.
 */
export function writeResult<R>(
  result: RbacResult<unknown>,
  refused: (refusal: RbacRefusal) => R,
): { ok: true } | R {
  if (result.ok) return { ok: true };
  if (result.status === undefined) throw new RbacAnswerLostError(result.error);
  return refused(result);
}
