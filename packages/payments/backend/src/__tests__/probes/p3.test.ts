import { it } from 'vitest';
import { part, world } from './kit';
const a = part('part:a', 1000), b = part('part:b', 700);
it('unsent part, reads down twice', async () => {
  for (const e of ['head', 'main']) for (const readBack of [true, false]) for (const how of ['first', 'openDue']) for (const sib of ['none', 'refundedNoRow']) {
    const w = world({ engine: e, readBack }); if (sib !== 'none') w.land(1000);
    w.outage.reads = 2; if (how === 'first') await w.live.firstAttempt(b); else await w.live.openDue(b);
    await w.sweepFor(60); const auto = w.sent.length; const left = w.outage.reads; w.outage.reads = 0;
    const seen: string[] = []; for (let i = 0; i < 3; i += 1) { const v = await w.live.press({ ...b, boundTo: `new-${i}` }); seen.push(`${w.sent.length}:${v?.refusal}`); await w.sweepFor(60); }
    const r = await w.row(b);
    console.log(`>> ${e} readBack=${readBack} ${how} sibling=${sib}: sent alone ${auto} (outage left ${left}), after 3 presses ${seen}; landed ${w.landed}; ${r?.settledHow}/${r?.exhausted}/${r?.refusal}`);
  } void a;
});
