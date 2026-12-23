import { it } from 'vitest';
import { part, world } from './kit';
const a = part('part:a', 1000), b = part('part:b', 700);
// B's baseline is written (clock true); B's ask is DOWN (nothing lands); A settles after it, stamped BEFORE it.
it('A clock behind', async () => {
  for (const engine of ['head', 'main']) for (const how of ['first', 'press', 'sweep']) for (const skewA of [0, -300, -2000, -20000]) for (const lost of ['DOWN', 'LOST']) {
    let over = 0, short = 0, lie = 0, n = 0; let ex = '';
    for (let i = 0; i < 40; i += 1) for (let j = 0; j < 40; j += 1) {
      const w = world({ engine }); w.script(b, lost, lost, lost, lost);
      const act = (k: any) => (r: any) => how === 'first' ? r.firstAttempt(k) : how === 'press' ? r.press(k) : r.runDue();
      if (how === 'sweep') await w.live.openDue(b);
      const pb = w.start(act(b), 0); const bAlive = await pb.step(i + 1);
      if (how === 'sweep') await w.live.openDue(a);
      const pa = w.start(act(a), skewA); const aAlive = await pa.step(j + 1);
      await pb.finish(); await pa.finish(); await w.sweepFor(60); await w.dayGoesOn(b);
      n += 1; const s = w.landed.reduce((p, q) => p + q, 0);
      if (s > 1700) over += 1; if (s < 1700) { short += 1; ex ||= `i=${i} j=${j} landed ${w.landed}`; }
      if (w.told.some((t) => !w.landed.includes(t.subject === 'part:a' ? 1000 : 700))) lie += 1;
      if (!aAlive) j = 99; if (!bAlive) i = 99;
    }
    console.log(`>> ${engine} ${how} skewA=${skewA} b=${lost}: n=${n} over=${over} short=${short} lie=${lie} ${ex}`);
  }
}, 280000);
it('sequence: B baseline, B down, A settles behind, B read again', async () => {
  for (const engine of ['head', 'main']) for (const how of ['first', 'press']) for (const skewA of [0, -300, -2000, -60000]) for (const gap of [50, 1000, 31000]) {
    const w = world({ engine }); w.script(b, 'DOWN');
    const act = (k: any) => (r: any) => how === 'first' ? r.firstAttempt(k) : r.press(k);
    await act(b)(w.boot(w.passes, 0)); w.time.at += gap;
    await act(a)(w.boot(w.passes, skewA)); await w.sweepFor(60); 
    console.log(`>> seq ${engine} ${how} skewA=${skewA} gap=${gap}: landed ${w.landed} told ${w.told.map((t) => t.subject)}`);
  }
});
