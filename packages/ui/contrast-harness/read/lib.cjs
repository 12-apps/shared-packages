exports.measure = (prefixes) => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true });
  const memo = {};
  const parse = (s) => { if (memo[s]) return memo[s]; let m = s.match(/^rgba?\(([^)]+)\)$/); let r; if (m) { const p = m[1].split(/[ ,/]+/).map(Number); r = [p[0], p[1], p[2], p[3] ?? 1]; } else { cx.clearRect(0,0,1,1); cx.fillStyle = s; cx.fillRect(0,0,1,1); const d = cx.getImageData(0,0,1,1).data; r = [d[0], d[1], d[2], d[3]/255]; } return memo[s] = r; };
  const over = (a, b) => { const k = a[3]; return [0,1,2].map((i) => a[i]*k + b[i]*(1-k)).concat(1); };
  const lum = (c) => { const f = c.slice(0,3).map((v) => { v/=255; return v<=.04045 ? v/12.92 : ((v+.055)/1.055)**2.4; }); return .2126*f[0]+.7152*f[1]+.0722*f[2]; };
  const ratio = (a,b) => { const x=lum(a), y=lum(b); return (Math.max(x,y)+.05)/(Math.min(x,y)+.05); };
  const hex = (c) => '#'+c.slice(0,3).map((v)=>Math.round(v).toString(16).padStart(2,'0')).join('');
  const out = [];
  const bgsOf = (el, usePoint, x, y) => {
    let chain = []; for (let e = el; e; e = e.parentElement) chain.push(e);
    if (usePoint) { const st = document.elementsFromPoint(x, y); const i = st.indexOf(el.closest('svg') || el); if (i >= 0) { const c2 = st.slice(i); chain = c2; } }
    const layers = []; for (const e of chain) { const cs = getComputedStyle(e); const g = cs.backgroundImage.match(/rgba?\([^)]+\)/g); let br = 1; const m = cs.filter.match(/brightness\(([\d.]+)\)/); if (m) br = +m[1]; const adj = (c) => [c[0]*br, c[1]*br, c[2]*br].map((v)=>Math.min(255,v)).concat(c[3]);
      if (g && /gradient/.test(cs.backgroundImage) && cs.webkitBackgroundClip !== 'text') { const stops = g.map((s)=>adj(parse(s))); layers.push(stops); if (stops.every((s)=>s[3]===1)) break; }
      const c = parse(cs.backgroundColor); if (c[3] > 0) { layers.push([adj(c)]); if (c[3] === 1) break; } }
    const canvas = [document.documentElement, document.body].map((e) => parse(getComputedStyle(e).backgroundColor)).find((c) => c[3] > 0); let acc = [canvas ? over(canvas, [255,255,255,1]) : [255,255,255,1]]; for (const l of layers.reverse()) acc = l.flatMap((s)=>acc.map((b)=>over(s,b)));
    return acc; };
  document.querySelectorAll('[data-case]').forEach((k) => {
    const id = k.dataset.case; if (prefixes && !prefixes.includes(id)) return;
    const push = (el, kind, color, label, r) => { if (!r.width || !r.height) return; let op = 1; for (let e = el; e && e !== k; e = e.parentElement) op *= +getComputedStyle(e).opacity; const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || op < .05) return;
      const ink = parse(color); if (ink[3] === 0) return; const bgs = bgsOf(el, !prefixes, r.left + r.width/2, r.top + r.height/2); let worst = null;
      for (const b of bgs) { const c = over([ink[0],ink[1],ink[2],ink[3]*op], b); const q = ratio(c,b); if (!worst || q < worst.q) worst = { q, c, b }; }
      out.push({ id, kind, label, ratio: +worst.q.toFixed(2), ink: hex(worst.c), bg: hex(worst.b) }); };
    const w = document.createTreeWalker(k, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const n = w.currentNode; const t = n.textContent.trim(); if (!t || n.parentElement.closest('style,script')) continue; const rg = document.createRange(); rg.selectNodeContents(n); const r = rg.getBoundingClientRect(); push(n.parentElement, 'text', getComputedStyle(n.parentElement).color, t.slice(0,14), r); }
    k.querySelectorAll('svg').forEach((s) => { const r = s.getBoundingClientRect(); const sh = s.querySelector('path,circle,line,polyline,rect'); if (!sh) return; const cs = getComputedStyle(sh); const col = cs.fill !== 'none' && !/^url/.test(cs.fill) && parse(cs.fill)[3] > 0 ? cs.fill : cs.stroke; if (col && col !== 'none') push(s, 'svg', col, s.dataset.ink || 'svg', r); });
    if (/^(Checkbox|Switch|Input|Select|Chip\/outlined|Button\/outline|Pagination\/dots)/.test(id)) k.querySelectorAll('*').forEach((e) => { const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); if (r.width < 6 || r.height < 6) return; const bw = parseFloat(cs.borderTopWidth); if (bw > 0 && cs.borderTopStyle !== 'none' && parse(cs.borderTopColor)[3] > 0) push(e.parentElement, 'border', cs.borderTopColor, 'border', r);
      else if (e.parentElement && k.contains(e.parentElement) && parse(cs.backgroundColor)[3] > 0) push(e.parentElement, 'fill', cs.backgroundColor, 'fill', r); });
  });
  return out;
};
