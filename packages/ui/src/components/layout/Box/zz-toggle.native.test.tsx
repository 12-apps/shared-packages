import { act, render } from '@testing-library/react';
import * as React from 'react';
import { writeFileSync } from 'node:fs';
import { I18nManager } from 'react-native';
import { it, vi } from 'vitest';
import { Box as Head } from './Box.native';
import { useContainerWidths as wHead } from './box-container.native';
import { Box as Main } from '../BoxMain/Box.native';
import { useContainerWidths as wMain } from '../BoxMain/box-container.native';

const page = { width: 600 };
let cache = new Map<Element, number>();
const css = new Map<string, string[]>();
const KEYS = ['padding-left', 'padding-inline-start', 'padding-right', 'padding-inline-end', 'border-left-width', 'border-inline-start-width', 'border-right-width', 'border-inline-end-width', 'flex-direction'];
function props(el: Element): string[] { const k = `${el.className}|${el.getAttribute('style')}`; let v = css.get(k); if (!v) { const c = getComputedStyle(el); css.set(k, v = KEYS.map((n) => c.getPropertyValue(n))); } return v; }
const num = (v: string | undefined) => { const n = parseFloat(v ?? ''); return Number.isFinite(n) ? n : 0; };
const len = (v: string | undefined, of: number) => (v?.endsWith('%') ? (num(v) * of) / 100 : num(v));
function insets(el: Element, parent: number): number {
  const c = props(el); const g = (k: string) => c[KEYS.indexOf(k)];
  const side = (phys: string, logi: string) => len(g(phys) || g(logi), parent);
  return side('padding-left', 'padding-inline-start') + side('padding-right', 'padding-inline-end')
    + num(g('border-left-width') || g('border-inline-start-width')) + num(g('border-right-width') || g('border-inline-end-width'));
}
/** Every block fills its parent's content box; a slot is the page. */
function widthOf(el: Element): number {
  if ((el as HTMLElement).dataset.slot !== undefined || el === document.body) return page.width;
  const hit = cache.get(el); if (hit !== undefined) return hit;
  const p = el.parentElement!; const pw = widthOf(p);
  const isSlot = (p as HTMLElement).dataset.slot !== undefined;
  const w = isSlot ? pw : pw - insets(p, p.parentElement ? widthOf(p.parentElement) : pw);
  cache.set(el, w); return w;
}
const seen = new Map<Element, number>(); let report: (e: Array<{ target: Element }>) => void = () => undefined;
vi.stubGlobal('ResizeObserver', class { constructor(r: typeof report) { report = r; } observe(n: Element) { if (!seen.has(n)) seen.set(n, -1); } unobserve(n: Element) { seen.delete(n); } disconnect() { seen.clear(); } });
Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get() { return widthOf(this as Element); } });
Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get: () => 300 });
function tick() { cache = new Map(); const ch = [...seen].filter(([n, l]) => n.isConnected && Math.abs(widthOf(n) - l) > 0.001).map(([target]) => ({ target })); ch.forEach(({ target }) => seen.set(target, widthOf(target))); if (ch.length) report(ch); return ch.length; }
let rounds = 0;
async function settle() { for (let i = 0; i < 10; i += 1) { let n = 0; await act(async () => { n = tick(); await vi.advanceTimersByTimeAsync(2); }); if (n === 0) return; rounds = Math.max(rounds, i + 1); } }

const LIBS = { head: [Head, wHead], main: [Main, wMain] } as const;
type S = Record<string, any>;
const OPT: Record<string, any[]> = {
  scroll: [undefined, true, 'end'],
  columns: [undefined, 2, 3],
  container: [undefined, 'k'],
  below: [undefined, { container: 'k', width: 500, direction: 'row' }],
  style: [undefined, { paddingHorizontal: 20 }, { padding: '10%' }, { paddingStart: 30 }, { borderWidth: 4 }],
  p: [undefined, 2],
  bordered: [undefined, true],
  direction: [undefined, 'row'],
  maxHeight: [undefined, 200],
};
type Seq = { a: S; b: S; key: string; mode: string };
const stat = new Map<string, any>();
const get = (id: string) => { let s = stat.get(id); if (!s) stat.set(id, s = { w: null, renders: 0, mounts: 0, calls: 0, bad: 0, trail: [] as any[] }); return s; };
const Reader = React.memo(({ id, use }: { id: string; use: () => any }) => {
  const s = get(id); const c = use(); s.renders += 1; s.ctx = JSON.stringify(c, (_k, v) => (v instanceof Map ? [...v] : v));
  React.useEffect(() => { s.mounts += 1; }, [s]); return null; });
function One({ lib, id, st, cb }: { lib: keyof typeof LIBS; id: string; st: S; cb: string }) {
  const [B, use] = LIBS[lib] as [any, any]; const { below, ...own } = st;
  const stable = React.useCallback((e: any) => { const s = get(id); s.calls += 1; const n = e.nativeEvent.target as HTMLElement; if (n?.dataset?.testid !== id) s.bad += 1; if (Math.abs(e.nativeEvent.layout.width - page.width) > 0.01) s.bad += 1; }, [id]);
  const on = cb === 'none' ? {} : { onLayout: cb === 'fresh' ? (e: any) => stable(e) : stable };
  return <div data-slot=""><B dataTestId={id} {...own} {...on}><Reader id={id} use={use} /><B dataTestId={`${id}-c`} below={below} direction="column" gap={1} /><i /></B></div>;
}
const read = (id: string) => {
  const c = document.querySelector(`[data-testid="${id}-c"]`) as HTMLElement; const box = document.querySelector(`[data-testid="${id}"]`) as HTMLElement;
  const chain: string[] = []; for (let e = c.parentElement!; e && e !== box; e = e.parentElement!) chain.push(e.style.flexBasis);
  const s = get(id);
  return `${chain.filter(Boolean).join('|') || '-'} dir:${props(c)[8]} ctx:${s.ctx}`;
};
const drawnOff = (id: string) => {
  const c = document.querySelector(`[data-testid="${id}-c"]`) as HTMLElement; const s = get(id);
  const k = /\["k",([\d.]+)\]/.exec(s.ctx ?? ''); if (!k) return null;
  const grid = c.parentElement!.style.flexBasis !== '' || c.parentElement!.parentElement!.style.flexWrap === 'wrap';
  const at = grid ? c.parentElement!.parentElement! : c.parentElement!;
  const drawn = widthOf(at) - insets(at, widthOf(at.parentElement!));
  return Math.abs(Number(k[1]) - drawn) > 0.5 ? `ctx ${k[1]} drawn ${drawn}` : null;
};
const freshOf = new Map<string, string>(); const fk = (st: S) => `${page.width}${JSON.stringify(st)}`;
const modeAt = (mode: string, onB: boolean) => (mode === 'add' ? (onB ? 'stable' : 'none') : mode === 'remove' ? (onB ? 'none' : 'stable') : mode);

function pairs(): Seq[] {
  const out: Seq[] = []; const styles = [0, 1, 2, 3, 4];
  const bases: S[] = [];
  for (const sc of OPT.scroll!) for (const co of [undefined, 2]) for (const ct of OPT.container!) for (const be of OPT.below!) for (const si of styles) for (const p of OPT.p!)
    { if (be && !ct) continue; bases.push({ scroll: sc, columns: co, container: ct, below: be, style: OPT.style![si], p }); }
  for (const a of bases) for (const key of Object.keys(OPT)) for (const v of OPT[key]!) {
    if (v === a[key]) continue;
    const modes = ['scroll', 'columns', 'container'].includes(key) ? ['none', 'stable', 'fresh', 'add', 'remove'] : ['none', 'stable'];
    for (const mode of modes) out.push({ a, b: { ...a, [key]: v }, key, mode });
  }
  // scroll together with another prop
  for (const a of bases) for (const key of ['columns', 'container', 'style', 'p']) for (const v of OPT[key]!) { if (v === a[key]) continue;
    for (const sc of OPT.scroll!) if (sc !== a.scroll) for (const mode of ['none', 'stable']) out.push({ a, b: { ...a, scroll: sc, [key]: v }, key: `scroll+${key}`, mode }); }
  return out;
}
const SW = process.env.SWAP !== 'off'; const DIR = process.env.DIR ?? 'ltr'; const [PART, PARTS] = (process.env.PART ?? '0/1').split('/').map(Number) as [number, number];
it('matrix', async () => {
  vi.useFakeTimers(); (I18nManager as any).doLeftAndRightSwapInRTL = SW; document.documentElement.dir = DIR;
  const all = pairs().filter((q) => process.env.MODES !== 'callers' || q.mode !== 'none').filter((_s, i) => i % PARTS === PART); const t0 = performance.now();
  const tally: Record<string, any> = {}; const ex: string[] = [];
  const note = (k: string, t: string) => { const n = (tally[k] = (tally[k] ?? 0) + 1); if (n <= 3) ex.push(`${k}\n   ${t}`); };
  const SIZE = 60;
  for (let at = 0; at < all.length; at += SIZE) {
    const some = all.slice(at, at + SIZE); stat.clear(); page.width = 600;
    const tree = (onB: boolean) => <>{some.flatMap((q, i) => (Object.keys(LIBS) as Array<keyof typeof LIBS>).map((lib) => <One key={`${lib}${i}`} lib={lib} id={`${lib}${i}`} st={onB ? q.b : q.a} cb={modeAt(q.mode, onB)} />))}</>;
    const steps: Array<[string, () => void]> = []; let onB = false; const r = render(tree(false));
    const flip = (v: boolean) => { onB = v; r.rerender(tree(onB)); };
    steps.push(['mount', () => undefined], ['->B', () => flip(true)], ['400', () => { page.width = 400; }], ['->A', () => flip(false)], ['600', () => { page.width = 600; }], ['->B again', () => flip(true)], ['->A 400', () => { flip(false); page.width = 400; }]);
    for (const [name, go] of steps) {
      go();
      const early = some.map((_q, i) => [read(`head${i}`), read(`main${i}`)]);
      await settle();
      // fresh mount of the same state
      const now = some.map((q) => (onB ? q.b : q.a));
      const need = [...new Map(now.filter((x) => !freshOf.has(fk(x))).map((x) => [fk(x), x])).values()]; const f = render(<>{need.map((x, i) => <One key={i} lib="head" id={`fresh${i}`} st={x} cb="none" />)}</>); if (need.length) await settle(); need.forEach((x, i) => freshOf.set(fk(x), read(`fresh${i}`)));
      some.forEach((q, i) => {
        const [h, m, fr] = [read(`head${i}`), read(`main${i}`), freshOf.get(fk(now[i]!))!];
        const off = drawnOff(`head${i}`); if (off) note(`width not as drawn [${now[i]!.scroll ? 'scroll' : 'still'}]${drawnOff(`main${i}`) ? ', main too' : ''}`, `${off} ${JSON.stringify(now[i])} @${name}`);
        const d = `${JSON.stringify(q.a)} -> ${q.key}=${JSON.stringify(q.b[q.key.replace('scroll+', '')])} scroll=${q.b.scroll} cb=${q.mode} @${name}\n   head ${h}\n   main ${m}\n   fresh ${fr}`;
        const cls = h === fr ? (m === fr ? 'ok' : 'ok, main differs') : m === fr ? 'WORSE than main' : h === m ? 'same as main, not fresh' : 'both off, differ';
        note(`${cls}`, d); if (h !== fr) note(`${cls} [${q.key}]`, d);
        const [eh, em] = early[i]!;
        if (eh !== em && em === fr) { note(`FIRST worse than main [${q.key}]`, `${d}\n   early head ${eh}\n   early main ${em}`); note(`FIRST worse than main, style ${JSON.stringify(now[i]!.style)}`, d); }
        if (eh !== em && eh === fr) note('first better than main', d);
        if (eh !== fr && em !== fr && eh !== em) note(`first both off, differ, style ${JSON.stringify(now[i]!.style)}`, `${d}\n   early head ${eh}\n   early main ${em}`);
        const H = get(`head${i}`); const M = get(`main${i}`);
        if (H.bad) note('BAD onLayout event', d); if (H.calls !== M.calls) note(`caller calls differ [${q.key}/${q.mode}]`, `${H.calls} vs ${M.calls} ${d}`); else note('caller calls equal', '');
        if (H.mounts !== M.mounts) note(`child mounts differ`, `${H.mounts} vs ${M.mounts} ${d}`);
        const dr = H.renders - M.renders; note(`child renders head-main ${dr}`, d); 
      });
      f.unmount(); [...stat.keys()].filter((k) => k.startsWith('fresh')).forEach((k) => stat.delete(k));
    }
    r.unmount();
    if (at === 0) console.log('first batch ms', performance.now() - t0, 'of', all.length);
    writeFileSync(process.env.OUT!, `${JSON.stringify({ done: Math.min(all.length, at + SIZE), of: all.length, rounds, tally }, null, 1)}\n${ex.join('\n')}\n`);
  }
}, 3_000_000);
