import { expireLapsedAcceptances, type ExpirySweepResult } from "./acceptance";
import { expireDisputes } from "./dispute-close";
import type { EngineContext } from "./ports";

/**
 * The minute's sweep: what a deadline ends. The orders nobody accepted, then
 * the disputes nobody answered (FUT-7710). A failure of the first does not
 * keep the second from running.
 */
export async function expireLapsed(ctx: EngineContext, now: Date): Promise<ExpirySweepResult> {
  try {
    return await expireLapsedAcceptances(ctx, now);
  } finally {
    await expireDisputes(ctx, now);
  }
}
