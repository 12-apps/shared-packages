# group14.py O MR HR: the four readings of one sweep in one file, agent-16/pairs-r4.md
import json,re,sys,collections,glob
O,MR,HR=sys.argv[1:4]; C=collections.Counter; need=lambda t,k:3 if k!='text' else (7 if t.endswith('-7') else 4.5)
base=lambda i:re.sub(r'/(primary|secondary|success|warning|danger|info|neutral)\b','',i)
o=[];p=o.append
# 1 matrix
d={MR:{},HR:{}}; nul=0
for l in open(O+'/pairs.jsonl'):
    x=json.loads(l)
    if x['ratio'] is None: nul+=1; continue
    if str(x.get('label')).startswith(x['id']+' '): continue
    k=(x['p'],x['t'],x['m'],x['state'],x['id'],x['kind'],str(x.get('label'))[:40]); e=d[x['r']]
    if k not in e or x['ratio']<e[k][0]: e[k]=(x['ratio'],x['ink'],x['bg'])
M,H=d[MR],d[HR]; one=C((('main only' if k in M else 'head only'),k[0],base(k[4]),k[5],k[6]) for k in M.keys()^H.keys())
B=[k for k in H if k in M and H[k][0]<M[k][0]-.005 and H[k][0]<need(k[1],k[5])-.005]
def cls(k):
    i=k[4]
    if re.search(r'disabled|/off/|/held/',i) or (re.match('Menubar|RadioGroup/segments',i) and k[6]=='Off'): return 'b'
    if i.startswith('Switch/') or i in('Badge/glass/primary','Badge/glass/success') or re.match(r'BtnS/(half|spin)',i): return 'a'
    return 'c'
g=collections.defaultdict(list)
for k in B: g[cls(k)].append(k)
# 2 tooltips
tip=[l for f in sorted(glob.glob(O+'/tips-*.txt')) for l in open(f)]; tw=[l.strip() for l in tip if 'WORSE' in l]; tm=[l for l in tip if 'MISSING' in l or 'ERR' in l]
tn=sum(int(re.search(r'of (\d+)',l)[1]) for l in tip if l.startswith('worse '))
# 3 menubar buttons
a,b=(json.load(open(f'{O}/mbs-{r}.json')) for r in (MR,HR)); mw=[(k,a[k],b[k]) for k in a.keys()&b.keys() if b[k]<a[k]-.005 and b[k]<need(k.split()[0],'text')-.005]
# 4 grounds
G={}
for q in ('web','native'):
    t=open(f'{O}/gr-{q}.cmp').read().split('\n'); lg=open(f'{O}/gr-{q}.log').read()
    G[q]=dict(typed=int(t[0].split()[-1]),read=int(t[1].split()[3]),low=int(t[1].split()[5]),un=t[1].split('unmatched ')[1],scenes=lg.count(' ok '),threw=lg.count('FAIL'),jobs=int(lg.split()[1]),rows=[l for l in t if l.startswith(q+' ') and ' read ' not in l])
print('matrix both',len(M.keys()&H.keys()),{c:len(v) for c,v in g.items()},'null',nul,'one side',sum(one.values()),one.most_common(8))
for k in g['c']: print('  C',k,M[k],H[k])
print('tips',tn,'worse',len(tw),'missing',len(tm)); print('menubar',len(a.keys()&b.keys()),'worse',mw,'one side',len(a.keys()^b.keys()))
for q in G: print(q,{k:v for k,v in G[q].items() if k!='rows'})
json.dump(dict(both=len(M.keys()&H.keys()),a=C(base(k[4])+' | '+k[0]+' | '+k[5] for k in g['a']),b=C(base(k[4]) for k in g['b']),c=[[*k,M[k],H[k]] for k in g['c']],one=[[*k,n] for k,n in one.items()],tn=tn,tw=tw,mb=len(a.keys()&b.keys()),mw=mw,G=G),open(O+'/sum.json','w'),indent=1)
