import { it } from 'vitest';
import { part, world } from './kit';
const a = part('part:a', 1000), b = part('part:b', 700);
// exhaustive: b runs i steps, a runs whole (or j steps), then the rest; skew of a vs b
const sum = (x: number[]) => x.reduce((p, q) => p + q, 0);
it('exhaustive pairs with skew', async () => {
  for (const engine of ['head', 'main']) for (const aHow of ['first', 'press', 'sweep']) for (const bHow of ['first', 'press', 'sweep']) for (const skewA of [-2000, -300, 0, 300, 2000]) {
    let over = 0, short = 0, n = 0; let ex = '';
    for (let i = 0; i < 40; i += 1) for (let j = 0; j < 40; j += 1) {
      const w = world({ engine }); w.script(b, 'LOST');
      const act = (how: string, k: any) => (r: any) => how === 'first' ? r.firstAttempt(k) : how === 'press' ? r.press(k) : r.runDue();
      if (bHow === 'sweep') await w.live.openDue(b); if (aHow === 'sweep') await w.live.openDue(a);
      const pb = w.start(act(bHow, b), 0); const bAlive = await pb.step(i + 1);
      const pa = w.start(act(aHow, a), skewA); const aAlive = await pa.step(j + 1);
      await pb.finish(); await pa.finish(); await w.sweepFor(60);
      n += 1; if (sum(w.landed) > 1700) { over += 1; ex ||= `i=${i} j=${j} landed ${w.landed} rowb ${JSON.stringify(await w.row(b))} rowa ${JSON.stringify(await w.row(a))}`; } if (sum(w.landed) < 1700) short += 1;
      if (!aAlive) j = 99; if (!bAlive) i = 99;
    }
    if (over || short) console.log(`${engine} a=${aHow} b=${bHow}(LOST) skewA=${skewA}: n=${n} over=${over} short=${short} ${engine === 'head' ? ex : ''}`);
  }
}, 280000);
