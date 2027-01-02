import os
import json,re,datetime as d,collections as C
S=os.environ['S']
t=lambda s:d.datetime.fromisoformat(s.replace('Z','+00:00'))
R=[l.rstrip('\n').split('\t') for l in open(S+'/runs.tsv') if l.strip()]
A=C.defaultdict(lambda:[0,C.Counter(),0.0,0])
wf=lambda p:p.split('/')[-1].split('.')[0]
for p,c,e,b,s,u,att,sha,title,i in R:
    a=A[wf(p)];a[0]+=1;a[1][c]+=1
    m=max(0,(t(u)-t(s)).total_seconds()/60)
    if c!='skipped' and m<360:a[2]+=m
    a[3]+=int(att)>1
print('runs',len(R))
for n,a in sorted(A.items(),key=lambda x:-x[1][2])[:14]:print(f'{n:20} n={a[0]:5} wall_min={round(a[2]):6} rerun={a[3]} {dict(a[1])}')
# durations
for w in ('tests','local-tests','tests-fast','db-parity','smoke'):
    h=sorted((t(x[5])-t(x[4])).total_seconds()/60 for x in R if wf(x[0])==w and x[1] in('success','failure'))
    if h:print(w,'p50 %.1f p90 %.1f n=%d'%(h[len(h)//2],h[int(len(h)*.9)],len(h)))
print('fail by wf/branch',C.Counter((wf(x[0]),x[3][:40]) for x in R if x[1]=='failure').most_common(14))
# per PR tests runs
per=C.Counter()
for x in R:
    if wf(x[0]) in('tests','local-tests') and x[1]!='skipped':
        per[x[3]]+=1
v=sorted(per.values());print('tests+local per branch p50 %d p90 %d max %d'%(v[len(v)//2],v[int(len(v)*.9)],v[-1]),per.most_common(8))
raw=open(S+'/pulls.json').read();dec=json.JSONDecoder();i=0;P=[]
while i<len(raw):
    o,i=dec.raw_decode(raw,i);P+=o
    while i<len(raw) and raw[i] in '\n\r ':i+=1
def stat(L,name):
    m=[p for p in L if p['merged_at']]
    h=sorted((t(p['merged_at'])-t(p['created_at'])).total_seconds()/3600 for p in m)
    q=lambda f:round(h[int(f*(len(h)-1))],1) if h else None
    print(name,'created',len(L),'merged',len(m),'closed-unmerged',sum(1 for p in L if p['closed_at'] and not p['merged_at']),'open',sum(1 for p in L if p['state']=='open'),'h p50/75/90',q(.5),q(.75),q(.9))
stat(P,'all')
w=[p for p in P if p['created_at']>='2026-12-26']
stat(w,'7d')
for a,b in [('2026-12-12','2026-12-19'),('2026-12-19','2026-12-26')]: stat([p for p in P if a<=p['created_at']<b],a)
op=[p for p in P if p['state']=='open'];print('open draft',sum(p['draft'] for p in op),'age>3d',sum(p['created_at']<'2026-12-30' for p in op))
print([(p['number'],p['title'][:36]) for p in w if p['closed_at'] and not p['merged_at']])
titles=[p['title'] for p in w]
print('fix/revert PRs',sum(bool(re.match(r'(fix|revert|Revert)',x)) for x in titles),'海报',sum('海报' in x for x in titles))
