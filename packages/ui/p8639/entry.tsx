import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { Box as Head } from '../src/components/layout/Box/Box.native';
import { Box as Main } from '../src/components/layout/zz_main/Box.native';
import { Box as Old } from '../src/components/layout/zz_old/Box.native';
const boxes: any = { head: Head, main: Main, old: Old };
const live: Record<string, { root: Root; host: HTMLElement; commits: number }> = {};
const item = (i: number, h: number) => <i key={i} data-item="" style={{ display: 'block', height: h }} />;
function Deep({ id, h }: any) { const [c, set] = React.useState(h); (live[id] as any).cells.add(set); return <i data-item="" style={{ display: 'block', height: c }} />; }
(window as any).draw = (which: string, props: any, o: any) => {
  const id = which;
  if (!live[id]) { const host = document.createElement('div'); document.body.append(host); live[id] = { root: createRoot(host), host, commits: 0 }; }
  const l = live[id]; (l as any).cells ??= new Set(); l.host.style.width = `${o.page ?? 505}px`; if (o.dir) l.host.dir = o.dir;
  const Box = boxes[which];
  let kids: any = o.deep ? Array.from({ length: o.n ?? 4 }, (_, i) => <Deep key={i} id={id} h={o.h ?? 4} />) : Array.from({ length: o.n ?? 4 }, (_, i) => item(i, o.h ?? 40));
  if (o.flip) kids = [<Box key="f" dataTestId="in" direction="column" below={{ container: 'k', width: o.flip, direction: 'row' }}>{[0, 1, 2, 3].map((i) => <i key={i} style={{ height: o.h ?? 60, width: 60, display: 'block' }} />)}</Box>, o.deep ? <Deep key="x" id={id} h={o.extra ?? 0} /> : <i key="x" style={{ display: 'block', height: o.extra ?? 0, flexShrink: 0 }} />];
  let tree: any = <Box {...props}>{kids}</Box>;
  if (o.nested) tree = <Box scroll height={o.nested}>{tree}</Box>;
  if (o.strict) tree = <React.StrictMode>{tree}</React.StrictMode>;
  flushSync(() => l.root.render(<React.Profiler id="x" onRender={() => { l.commits++; }}>{tree}</React.Profiler>));
};
(window as any).more = (w: string, n: number) => (live[w] as any).cells.forEach((set: any) => set(n));
(window as any).drop = (w: string) => { live[w]?.root.unmount(); live[w]?.host.remove(); delete live[w]; };
(window as any).read = (w: string) => {
  const l = live[w]; const items = [...l.host.querySelectorAll('[data-item]')];
  const top = items[0]?.getBoundingClientRect().top; const row = items.filter((e) => Math.abs(e.getBoundingClientRect().top - top!) < 1).length;
  const i = l.host.querySelector('[data-testid=in]') as HTMLElement | null;
  return { commits: l.commits, out: i ? getComputedStyle(i).flexDirection : String(row) };
};
