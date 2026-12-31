const V='/home/user/wt/sp-8028/.verify/';
for (const h of ['web','native']) { const L=(w)=>new Map(require(V+w+'/ratios-'+h+'.json').map(s=>[[s.name,s.mode,s.state,s.width].join('|'),s.rows]));
 const b=L('before'),a=L('after'),out=new Map(),low=new Map();let mis=0;
 for(const [k,rows] of a){const [n,m,st,w]=k.split('|');const br=b.get(k)||[];if(br.length!==rows.length)mis++;
  rows.forEach((r,i)=>{const o=br[i]||{};if(o.ink!==r.ink||o.bg!==r.bg){const s=`${n} ${m} ${st} "${r.text}" ${o.ink}/${o.bg} ${o.ratio} -> ${r.ink}/${r.bg} ${r.ratio}`;out.set(s,(out.get(s)||[]).concat(w));}
   if(r.ratio<4.5){const s=`${n} ${m} ${st} "${r.text}" ${r.ink}/${r.bg} ${r.ratio} (before ${o.ratio})`;low.set(s,(low.get(s)||[]).concat(w));}});}
 console.log('=====',h,'row mismatches',mis);for(const[s,w]of out)console.log(s,'@',w.join());console.log('-- under 4.5 after');for(const[s,w]of low)console.log(s,'@',w.join());}
