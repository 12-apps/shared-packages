import { it } from 'vitest';
import { part, world } from './kit';
const b = part('problem-report:1', 700);
it('blind provider: a plain refusal, then a press', async () => {
  for (const s of ['REFUSED', 'FAILED', 'NOT_YET']) {
    const w = world({ engine: 'head', readBack: false }); w.script(b, s, s, s, s, 'OK');
    await w.live.openDue(b); await w.sweepFor(60); const n = w.landed.length; for (let i = 0; i < 6; i += 1) { await w.live.press(b); await w.sweepFor(30); }
    console.log(`>> blind ${s}: alone ${n}, after presses ${w.landed.length}`);
  }
});
