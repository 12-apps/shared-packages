import { it } from 'vitest';
import { part, world } from './kit';
const b = part('part:b', 700);
const show = (r: any) => r && `${r.settledHow ?? 'open'}/${r.exhausted ? 'pending' : r.nextAt ? 'due' : '-'}/att${r.attempt}/${r.refusal}`;
it('same claim: unread twice, then pressed', async () => {
  for (const e of ['head', 'main']) for (const readBack of [true, false]) for (const how of ['first', 'openDue']) {
    const w = world({ engine: e, readBack }); w.outage.reads = 2;
    if (how === 'first') await w.live.firstAttempt(b); else await w.live.openDue(b);
    let mins = 0; while (w.outage.reads > 0 && mins < 60) { await w.sweepFor(1); mins += 1; }
    await w.sweepFor(60); const alone = w.sent.length; w.outage.reads = 0;
    for (let i = 0; i < 5; i += 1) { await w.live.press(b); await w.sweepFor(60); }
    console.log(`>> unread2 ${e} readBack=${readBack} ${how}: outage over by min ${mins}; sent alone ${alone}; after 5 presses sent ${w.sent.length} landed ${w.landed.join('+') || 0}; ${show(await w.row(b))}; trail ${w.trail.at(-1)}`);
  }
});
it('refused / not connected at first, claim released, pressed under a new claim', async () => {
  for (const e of ['head', 'main']) for (const readBack of [true, false]) for (const s of ['REFUSED', 'NODISPATCH', 'FAILED']) for (const old of [0, 1000]) {
    const w = world({ engine: e, readBack }); if (old) w.land(old); w.script(b, s); try { await w.live.firstAttempt(b); } catch { /* host releases */ }
    const again = { ...b, boundTo: 'claim-2' }; for (let i = 0; i < 3 && w.landed.length === (old ? 1 : 0); i += 1) { await w.live.press(again); await w.sweepFor(60); }
    console.log(`>> released ${e} readBack=${readBack} ${s} earlier money with no row=${old}: sent ${w.sent.length} landed ${w.landed.join('+') || 0}; ${show(await w.row(b))}; trail ${w.trail.at(-1)}`);
  }
});
