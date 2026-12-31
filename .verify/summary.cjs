const rows = require(process.argv[2]); const seen = new Map();
for (const s of rows) for (const r of s.rows) { if (r.gradient) continue; const k = [s.name, s.mode, s.state, r.text, r.ink, r.bg, r.ratio, r.opacity ?? ''].join(' | '); seen.set(k, [...(seen.get(k) ?? []), s.width]); }
for (const [k, w] of seen) console.log(k, w.length === 4 ? '' : w.join());
