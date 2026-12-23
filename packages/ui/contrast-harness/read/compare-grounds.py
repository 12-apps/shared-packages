# gcmp.py out.jsonl MR HR [show]: per ground, what was read on both refs and what reads lower than main and under the declared ratio
import json,sys,collections
f,MR,HR=sys.argv[1:4]; N=int(sys.argv[4]) if len(sys.argv)>4 else 60
d={MR:{},HR:{}}
TYPED=('cls-ink','sx-ink','sx-list-ink')  # a colour typed in className or sx: not a supported way to colour a Button (owner, 2026-12-22)
typed=set()
for l in open(f):
    try:x=json.loads(l)
    except: continue
    if x['r'] not in d: continue
    k=(x['p'],x['s'],x['t'],x['m'],x['state'],x['kind'],x['label'],x.get('case',''))
    if x['label'].startswith(TYPED): typed.add(k); continue
    e=d[x['r']]
    if k not in e or x['ratio']<e[k][0]: e[k]=(x['ratio'],x['ink'],x['bg'])
M,H=d[MR],d[HR]; need=lambda k:3 if k[5]!='text' else 7 if k[2].endswith('-7') else 4.5
both=M.keys()&H.keys(); bad=[k for k in both if H[k][0]<M[k][0]-.005 and H[k][0]<need(k)-.005]
fam=lambda s:'-'.join(s.split('-')[:2]) if s.startswith('own') else s.split('-')[0]
tot=collections.Counter((k[0],fam(k[1])) for k in both); lo=collections.Counter((k[0],fam(k[1])) for k in bad)
un=collections.Counter((k[0],fam(k[1]),'main only' if k in M else 'head only') for k in M.keys()^H.keys())
print('typed colour, not counted',len(typed)); print('read on both',len(both),'lower',len(bad),'unmatched',sum(un.values()),dict(un.most_common(12)))
for g in sorted(tot): print(f'{g[0]:7}{g[1]:12} read {tot[g]:6} lower {lo[g]}')
q=collections.defaultdict(set)
for k in bad: q[(k[0],k[1],k[2],k[3],k[6],round(M[k][0],2),round(H[k][0],2),M[k][1:],H[k][1:])].add(k[4])
for a,v in sorted(q.items(),key=lambda z:z[0][6]-z[0][5])[:N]: print(*a,sorted(v)[:4])
print('groups',len(q))
