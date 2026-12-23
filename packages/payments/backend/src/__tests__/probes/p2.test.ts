import { it } from 'vitest';
import { part, world, MIN } from './kit';
const a = part('part:a', 1000), b = part('part:b', 700), c = part('part:c', 300);
const show = (r: any) => r && `${r.settledHow ?? 'open'}/${r.exhausted ? 'pending' : r.nextAt ? 'due' : '-'}/att${r.attempt}/${r.refusal}/base${r.refundedBeforeCents}`;
const both = ['head', 'main'];
const say = (...x: any[]) => console.log('>> ' + x.join(' '));
it('item 2: exact sum', async () => {
  const cases: [string, (w: any) => Promise<void>][] = [
    ['settled sibling explains total', async (w) => { await w.live.firstAttempt(a); }],
    ['pending UNKNOWN sibling landed', async (w) => { w.script(a, 'LOST'); await w.live.firstAttempt(a); w.outage.reads = 50; await w.sweepFor(60); w.outage.reads = 0; }],
    ['outside refund = part, sibling settled', async (w) => { await w.live.firstAttempt(a); w.land(700); }],
    ['outside refund only (no sibling)', async (w) => { w.land(700); }],
    ['outside refund = unsent sibling c amount', async (w) => { await w.live.firstAttempt(a); w.land(300); }],
    ['total reads late (below settled sum)', async (w) => { await w.live.firstAttempt(a); w.lag.cents = 1000; }],
    ['sibling by hand + outside money', async (w) => { w.script(a, 'DOWN', 'DOWN', 'DOWN', 'DOWN'); await w.live.firstAttempt(a); await w.live.settleByHand(a); w.land(1000); }],
  ];
  for (const [name, setup] of cases) for (const e of both) for (const mode of ['firstReadDown', 'openDue', 'pressAfterReadDown']) {
    const w = world({ engine: e }); await setup(w); const before = w.sent.length;
    if (mode !== 'openDue') { w.outage.reads = 1; try { const r = await w.live.firstAttempt(b); void r; } catch (x) { say('threw', x); } } else await w.live.openDue(b);
    w.outage.reads = 0; if (mode === 'pressAfterReadDown') await w.live.press(b);
    await w.sweepFor(3); w.lag.cents = 0; await w.sweepFor(60);
    say(`[${name}] ${e} ${mode}: after setup sent=${w.sent.slice(before)} landed=${w.landed} row b=${show(await w.row(b))} trail b=${w.trail.filter((t: string) => t.startsWith('part:b')).slice(-1)}`);
  }
});
it('item 2b: two equal parts, one lost', async () => {
  const x = part('part:x', 700), y = part('part:y', 700);
  for (const e of both) for (const order of ['xy', 'yx']) { const w = world({ engine: e }); w.script(x, 'LOST', 'OK', 'OK'); const [p, q] = order === 'xy' ? [x, y] : [y, x]; await w.live.firstAttempt(p); await w.live.firstAttempt(q); await w.sweepFor(60); await w.dayGoesOn(x, y); say(`equal ${e} ${order}: landed ${w.landed} x=${show(await w.row(x))} y=${show(await w.row(y))}`); }
});
it('item 3: eight parts, provider down', async () => {
  for (const down of [0, 1, 3, 10]) for (const outageReads of [0, 40]) for (const n of [4, 8]) {
    const w = world({}); const ks = Array.from({ length: n }, (_, i) => part(`part:${i}`, 100 + i));
    for (const k of ks) { w.script(k, ...Array(down).fill('DOWN')); }
    w.outage.reads = outageReads;
    await Promise.all(ks.map((k) => w.live.firstAttempt(k)));
    let done = -1; for (let m = 1; m <= 24 * 60; m += 1) { await w.sweepFor(1); const rows = await Promise.all(ks.map(w.row)); if (rows.every((r: any) => r.settledAt || r.exhausted)) { done = m; break; } }
    const rows = await Promise.all(ks.map(w.row));
    say(`${n} parts, each send DOWN x${down}, reads down x${outageReads}: all resolved after ${done} min; settled ${rows.filter((r: any) => r.settledAt).length}, pending ${rows.filter((r: any) => r.exhausted && !r.settledAt).length}; sent ${w.sent.length} landed ${w.landed.length}; pending told ${w.trail.length} trails, tracker ${w.tracker.length}`);
  }
});
it('item 3b: sibling pressed again and again', async () => {
  const w = world({}); w.script(a, ...Array(200).fill('DOWN')); await w.live.firstAttempt(a); await w.live.firstAttempt(b);
  let m = 0; for (; m < 600 && !w.landed.length; m += 1) { await w.live.press(a); await w.sweepFor(1); }
  say(`sibling a pressed every minute, always DOWN: b landed after ${m} min; b row ${show(await w.row(b))} trails of b ${w.trail.filter((t: string) => t.startsWith('part:b')).length}`);
});
it('item 4: death at each step', async () => {
  for (const e of both) for (const answer of ['OK', 'LOST']) for (const owed of [true, false]) for (const how of ['first', 'sweep']) {
    const out: string[] = [];
    for (let k = 0; k < 40; k += 1) {
      const w = world({ engine: e, stillOwed: () => owed || !dead }); let dead = false; w.script(b, answer);
      if (how === 'sweep') await w.live.openDue(b);
      const p = w.start((r: any) => how === 'first' ? r.firstAttempt(b) : r.runDue()); const alive = await p.step(k + 1); dead = true;
      const atDeath = `${w.landed.length ? 'L' : '-'}${w.sent.length}`;
      const row0 = show(await w.row(b)); const lastCall = w.calls.at(-1);
      await w.sweepFor(60);
      out.push(`   k${k} last=${lastCall} landed@death=${atDeath} row@death=${row0} => landed ${w.landed.join('+') || 0} told ${w.told.length} row=${show(await w.row(b))}`);
      if (!alive) break;
    }
    say(`DEATH ${e} ${how} ${answer} stillOwedAfter=${owed}\n` + [...new Set(out.map((o) => o.replace(/^   k\d+ /, '   ')))].join('\n'));
  }
});
it('item 5: whole charge calls', async () => {
  const k = part('order', null);
  for (const s of ['OK', 'LOST', 'DOWN', 'REFUSED', 'NOT_YET', 'FAILED', 'NODISPATCH', 'NOTHING']) for (const prisma of [false, true]) { const got = await Promise.all(both.map(async (e) => {
    const w = world({ engine: e, prisma }); if (s === 'NOTHING') w.land(11050); else w.script(k, s); let r: any; try { r = await w.live.firstAttempt(k); } catch (x: any) { r = { threw: x.message }; }
    const first = [...w.calls]; const row = await w.row(k); await w.sweepFor(60); 
    return JSON.stringify({ kind: r.kind, threw: r.threw, err: r.error?.message, cents: r.refundedCents, snap: r.snapshot?.status, rowInAnswer: !!r.row, first, row, all: w.calls.length, landed: w.landed, trail: w.trail, tracker: w.tracker, told: w.told, end: await w.row(k) }); }));
    say(`whole ${s} prisma=${prisma}: ${got[0] === got[1] ? 'IDENTICAL' : 'DIFFERENT\n h ' + got[0] + '\n m ' + got[1]} calls ${JSON.parse(got[0]!).first}`); }
});
it('blind provider', async () => {
  for (const e of both) for (const reads of [0, 1, 2, 9]) for (const s of ['OK', 'DOWN', 'LOST', 'NOT_YET', 'REFUSED', 'FAILED']) {
    const w = world({ engine: e, readBack: false }); w.outage.reads = reads; w.script(b, s); const r = await w.live.firstAttempt(b); const n1 = w.sent.length; await w.sweepFor(60); const n2 = w.sent.length; w.outage.reads = 0; await w.live.press(b); await w.sweepFor(60);
    say(`blind ${e} readsDown=${reads} ${s}: first=${r.kind} row=${!!r.row} sent first ${n1}, sweep ${n2}, after press ${w.sent.length}; landed ${w.landed}; row ${show(await w.row(b))}`); }
});
it('per-attempt cost of a part', async () => { for (const e of both) { const w = world({ engine: e }); await w.live.firstAttempt(b); say(`cost ${e} first part: ${w.calls}`); const v = world({ engine: e }); await v.live.openDue(b); v.calls.length = 0; await v.live.runDue(); say(`cost ${e} sweep part: ${v.calls}`); } void c; void MIN; });
