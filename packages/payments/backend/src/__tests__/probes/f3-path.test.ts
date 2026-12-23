import { it } from 'vitest';
import { part, world } from './kit';
const b = part('part:b', 700);
// attempt 1 answers a KNOWN refusal; attempt 2 is sent, lands, and the process dies; then the claim ends and a new claim presses.
it('known refusal hides a lost ask', async () => {
  for (const e of ['head', 'main']) for (const readBack of [true, false]) for (const end of ['endSeries', 'closed']) {
    const w = world({ engine: e, readBack });
    w.script(b, 'NOT_YET', 'OK');
    await w.live.openDue(b); await w.live.runDue();
    for (let i = 0; i < (end === 'closed' ? 1 : 1); i += 1) w.time.at += 5 * 60_000 + 1000;
    const p = w.start((r: any) => r.runDue());
    while (w.landed.length === 0) await p.step(); // the send landed, the process is gone
    w.time.at += 3 * 60_000;
    const died = await w.row(b);
    await w.live.end(b).catch((x: any) => console.log(String(x)));
    const ended = await w.row(b);
    const again = { ...b, boundTo: 'claim-2' };
    await w.live.press(again); await w.sweepFor(60);
    console.log(`>> ${e} readBack=${readBack}: row died refusal=${died.refusal} baseline=${died.refundedBeforeCents} exhausted=${died.exhausted}; ended refusal=${ended.refusal} ${ended.settledHow}; landed ${w.landed}; now ${JSON.stringify(await w.row(b))}`);
    break;
  }
});
