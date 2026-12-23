import { it } from 'vitest';
import { part, world } from './kit';
const a = part('part:a', 1000), b = part('part:b', 700);
it('sequential, A clock ahead', async () => {
  for (const engine of ['head', 'main']) for (const how of ['first', 'press', 'sweep']) for (const gap of [50, 200, 400]) for (const person of [false, true]) {
    const w = world({ engine }); w.script(b, 'LOST');
    const act = (k: any) => (r: any) => how === 'first' ? r.firstAttempt(k) : how === 'press' ? r.press(k) : r.runDue();
    if (how === 'sweep') await w.live.openDue(a);
    await act(a)(w.boot(w.passes, 300));
    w.time.at += gap;
    if (how === 'sweep') await w.live.openDue(b);
    await act(b)(w.boot(w.passes, 0));
    await w.sweepFor(60); if (person) await w.dayGoesOn(b);
    console.log(`${engine} ${how} A 300ms ahead, B starts ${gap}ms after A ended, person=${person}: landed ${w.landed}`);
  }
});
