import { it } from 'vitest';
import { part, world } from './kit';
const b = part('problem-report:1', 700);
it('host asks a report again after a death', async () => {
  for (const e of ['head', 'main']) for (const readBack of [true, false]) for (const s of ['OK', 'LOST']) for (const again of ['first', 'press']) {
    const out: string[] = [];
    for (let k = 0; k < 14; k += 1) {
      let dead = false; const w = world({ engine: e, readBack, stillOwed: () => !dead }); w.script(b, s);
      const p = w.start((r: any) => r.firstAttempt(b)); const alive = await p.step(k + 1); dead = true; const at = w.landed.length;
      await w.sweepFor(10); dead = false;
      const r = again === 'first' ? await w.live.firstAttempt(b) : await w.live.press(b); await w.sweepFor(60);
      out.push(`${at ? 'landed' : 'unsent'}@death->${w.landed.length}x(${r?.kind ?? (r === null ? 'null' : 'view')})`); if (!alive) break;
    }
    console.log(`>> again ${e} readBack=${readBack} ${s} ${again}: ${[...new Set(out)].join(' ')}`);
  }
});
