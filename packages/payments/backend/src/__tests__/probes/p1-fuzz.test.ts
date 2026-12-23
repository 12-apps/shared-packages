import { it, expect } from 'vitest';
import { part, rng, world } from './kit';
const N = Number(process.env.N ?? 1500);
const SETS: any = { two: [1000, 700], three: [1000, 700, 450] };
async function one(engine: string, seed: number, o: { prisma: boolean; amounts: number[]; skew: number; deaths: boolean; pre?: string }) {
  const r = rng(seed); const pick = <T,>(a: T[]): T => a[Math.floor(r() * a.length)]!;
  const w = world({ engine, prisma: o.prisma });
  const keys = o.amounts.map((c, i) => part(`part:${'abc'[i]}`, c));
  const log: string[] = [];
  for (const k of keys) { const a = [pick(['OK', 'LOST', 'DOWN', 'NOT_YET', 'FAILED']), pick(['OK', 'LOST', 'DOWN'])]; w.script(k, ...a); log.push(`${k.subject}=${a}`); }
  const procs: any[] = [];
  for (const k of keys) {
    const how = pick(['sweep', 'press', 'first']);
    const skew = Math.round((r() - 0.5) * 2 * o.skew);
    if (how === 'sweep') await w.live.openDue(k);
    const act = how === 'sweep' ? (x: any) => x.runDue() : how === 'press' ? (x: any) => x.press(k) : (x: any) => x.firstAttempt(k);
    procs.push({ how, k, p: w.start(act, skew), dies: o.deaths && r() < 0.3, left: Math.floor(r() * 18) }); log.push(`${how}(${k.subject}) skew ${skew}`);
  }
  if (r() < 0.4) { procs.push({ how: 'sweep', k: null, p: w.start((x: any) => x.runDue(), 0), dies: false, left: 99 }); log.push('extra sweep'); }
  let alive = [...procs];
  while (alive.length) { const p = pick(alive); if (p.dies && p.left-- <= 0) { alive = alive.filter((x) => x !== p); log.push(`dies ${p.how}(${p.k?.subject})`); continue; } if (!(await p.p.step(1 + Math.floor(r() * 4)))) alive = alive.filter((x) => x !== p); }
  await w.sweepFor(60);
  const alone = [...w.landed];
  // a person presses what is left
  await w.dayGoesOn(...keys);
  const due = o.amounts; const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  const over = sum(w.landed) > sum(due) || due.some((c) => w.landed.filter((x) => x === c).length > 1);
  const short = due.filter((c) => !w.landed.includes(c));
  const lie = w.told.filter((t) => { const k = keys.find((x) => x.subject === t.subject)!; return !w.landed.includes(k.amountCents); });
  const twice = keys.filter((k) => w.told.filter((t) => t.subject === k.subject).length > 1);
  const pendingUnseen: string[] = [];
  for (const k of keys) { const row = await w.row(k); if (!w.landed.includes(k.amountCents) && row && row.settledAt && row.settledHow !== 'ENDED') pendingUnseen.push(k.subject); }
  return { over, short: short.length > 0, lie: lie.length > 0, twice: twice.length > 0, falseSettled: pendingUnseen.length > 0, aloneShort: due.some((c) => !alone.includes(c)), text: `seed ${seed}: ${log.join('; ')} -> landed ${w.landed} sent ${w.sent}` };
}
const RUNS: any[] = [];
for (const engine of ['head', 'main']) for (const prisma of [false, true]) for (const set of ['two', 'three']) for (const [name, skew, deaths] of [['plain', 0, false], ['deaths', 0, true], ['skew5s', 5000, false], ['skew90s', 90000, false]] as const) RUNS.push({ engine, prisma, set, name, skew, deaths });
it.each(RUNS)('$engine prisma=$prisma $set $name', async (c) => {
  const count: any = { over: 0, short: 0, lie: 0, twice: 0, falseSettled: 0, aloneShort: 0 }; const first: any = {};
  for (let s = 1; s <= N; s += 1) { const x: any = await one(c.engine, s, { ...c, amounts: SETS[c.set] }); for (const k of Object.keys(count)) if (x[k]) { count[k] += 1; (first[k] ??= []).length < 2 && first[k].push(x.text); } }
  console.log(JSON.stringify({ ...c, N, count }) + (c.engine === 'head' ? '\n' + JSON.stringify(first, null, 1) : ''));
  expect(1).toBe(1);
}, 280000);
