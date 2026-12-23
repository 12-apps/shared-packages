import { it } from 'vitest';
import { part, world } from './kit';
const a = part('part:a', 1000), b = part('part:b', 700);
it('B asked, nothing landed, ran out or refused; A behind settles; B pressed', async () => {
  for (const bEnd of ['REFUSED', 'DOWN x4']) for (const bHow of ['press', 'first']) for (const aHow of ['first', 'press']) for (const gap of [100, 1000]) for (const skewA of [0, -300, -2000]) {
    const out: string[] = [];
    for (const engine of ['main', 'head']) {
      const w = world({ engine }); w.script(b, ...(bEnd === 'REFUSED' ? ['REFUSED'] : ['DOWN', 'DOWN', 'DOWN', 'DOWN']));
      const act = (how: string, k: any) => (r: any) => how === 'first' ? r.firstAttempt(k) : r.press(k);
      await act(bHow, b)(w.live);
      if (bEnd !== 'REFUSED') for (const s of [31, 271, 601]) { w.time.at += s * 1000; await w.live.runDue(); }
      w.time.at += gap;
      await act(aHow, a)(w.boot(w.passes, skewA));
      w.time.at += 60_000; await w.live.press(b); await w.sweepFor(60); await w.live.press(b); await w.sweepFor(60);
      const lie = w.told.some((t) => !w.landed.includes(t.subject === 'part:a' ? 1000 : 700));
      out.push(`${engine}: ${w.landed}${lie ? ' LIE' : ''}`);
    }
    console.log(`>> b=${bHow}/${bEnd} a=${aHow} gap=${gap} skewA=${skewA} | ${out.join(' | ')}`);
  }
});
