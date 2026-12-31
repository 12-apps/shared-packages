import { createTheme } from '../packages/ui/node_modules/@mui/material/styles/index.js';
import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { readableInk, DEFAULT_SURFACES } from '../packages/app-shell/src/core/brand-palette';
import { createUiTheme } from '../packages/ui/src/tokens/theme';
import { paletteRole, augmentColor } from '../packages/ui/src/tokens/palette-role';
import { getContrastRatio } from '../packages/ui/src/tokens/color';
import { muiThemeOptionsFrom } from '../packages/ui/src/provider/mui-bridge';
import { variantStyles } from '../packages/ui/src/components/form/Button/Button.variants';
import { getColorFromTheme } from '../packages/ui/src/components/form/Button/Button.styles';
const r = (p: any) => getContrastRatio(p.contrastText, p.main).toFixed(2);
const out: string[] = [];
const host: Record<string, string> = { PIMENTA:'#D42B1F', CHAMA:'#EE7B1F', DOURADO:'#F5A623', DOURADO_ESCURO:'#8C5908', BRASA_2:'#7C2A1C', PIMENTA_CLARA:'#FF7A6E', POS:'#0B5D6E', POS2:'#E3F0F2', POS3:'#8C1D18', TERRACOTA:'#B4552E', TERRACOTA_SUAVE:'#9A4927', PETROLEO:'#2C6E6A', POSITIVO:'#2F7A45', NEGATIVO:'#A83A2A', ATENCAO:'#8A6408', POSITIVO_NOITE:'#45B466', NEGATIVO_NOITE:'#DF8D81', ATENCAO_NOITE:'#D99D0D', PETROLEO_NOITE:'#46AFA8' };
it('host', () => { for (const [k, h] of Object.entries(host)) { const b = augmentColor(h), a = paletteRole(h); out.push(`host ${k} ${h} ${r(b)} ${b.main === a.main && b.contrastText === a.contrastText ? 'unchanged' : `=> ${a.main}/${a.contrastText} ${r(a)}`}`); } });
it('tenant', () => {
  const named = ['#5B57E0','#0E9F6E','#7ED957','#112233','#808080','#000000','#ffffff','#D42B1F','#1565C0','#E91E63','#FF5722','#8B5CF6','#6366F1','#9C27B0','#00897b'];
  for (const mode of ['light','dark'] as const) {
    let n = 0, c = 0, inkOnly = 0; const fails: string[] = [];
    const one = (hex: string, show: boolean) => { const m = readableInk(hex, DEFAULT_SURFACES[mode], 4.5); const b = augmentColor({ main: m, light: hex }), a = paletteRole({ main: m, light: hex }); const ch = a.main !== b.main || a.contrastText !== b.contrastText; const pg = getContrastRatio(a.main, DEFAULT_SURFACES[mode]);
      if (show) out.push(`tenant ${mode} ${hex}: ${b.main}/${b.contrastText} ${r(b)} ${ch ? `=> ${a.main}/${a.contrastText} ${r(a)} page ${pg.toFixed(2)}` : 'unchanged'}`);
      return { ch, same: a.main === b.main, pg }; };
    named.forEach((h) => one(h, true));
    for (let R = 0; R < 256; R += 15) for (let G = 0; G < 256; G += 15) for (let B = 0; B < 256; B += 15) { const h = '#' + [R,G,B].map((x) => x.toString(16).padStart(2,'0')).join(''); const x = one(h, false); n++; if (x.ch) { c++; if (x.same) inkOnly++; if (x.pg < 4.5) fails.push(h); } }
    out.push(`sweep ${mode}: ${c}/${n} change, ${inkOnly} ink only, page<4.5 on ${fails.length} ${fails.slice(0,5)}`);
  }
});
it('button', () => { for (const mode of ['light','dark'] as const) {
  const after = createTheme(muiThemeOptionsFrom(createUiTheme({ mode })) as any); const before = createTheme({ ...muiThemeOptionsFrom(createUiTheme({ mode, contrast: { text: 3 } })), contrast: undefined } as any);
  for (const color of ['primary','secondary','success','warning','info','danger','neutral']) { const all = (t: any): any => Object.fromEntries(['solid','outline','ghost','text','glass','gradient'].map((v) => [v, variantStyles(t, v, getColorFromTheme(t, color), color)])); const sb = all(before), sa = all(after);
    for (const v of Object.keys(sa)) { const d: string[] = []; const walk = (x: any, y: any, p: string) => { for (const k of new Set([...Object.keys(x ?? {}), ...Object.keys(y ?? {})])) { const X = x?.[k], Y = y?.[k]; if (X && typeof X === 'object') walk(X, Y, `${p}${k} `); else if (X !== Y) d.push(`${p}${k}: ${X} => ${Y}`); } }; walk(sb[v], sa[v], ''); if (d.length) out.push(`button ${mode} ${color} ${v}\n    ${d.join('\n    ')}`); } } } });
it('w', () => writeFileSync('/tmp/claude-0/s/673474429436/scratchpad/agent-16/tables.txt', out.join('\n')));
