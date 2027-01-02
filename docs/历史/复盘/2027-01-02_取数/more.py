import json,glob,os,re,collections as C,datetime as dt
S=os.environ['S']
d=json.load(open(S+'/w.json'));R=[r for r in d['rows'] if not r['sub']]
def kind(t):
    for k,p in [('海报/视觉','海报|图|卡片|icon|插画|logo|样式|版式|效果'),('合并/收尾/接力','合并|收尾|归档|交接|推进|接力|盯|落地|上线'),('流程/复盘/工具','流程|复盘|护栏|脚本|自动|CI|测试'),('数据采集','球场|数据|收录|核对|地图|赛程'),('功能/修复','.')]:
        if re.search(p,t or ''):return k
agg=C.defaultdict(lambda:[0,0,0])
for r in R:
    k=kind(r['title']);tok=r.get('cache_read',0)+r.get('cache_write',0)+r.get('out',0)+r.get('in',0)
    a=agg[k];a[0]+=1;a[1]+=tok;a[2]+=r.get('api_calls',0)
tot=sum(a[1] for a in agg.values())
for k,a in sorted(agg.items(),key=lambda x:-x[1][1]):print(k,'会话',a[0],'token亿 %.2f %.0f%%'%(a[1]/1e8,100*a[1]/tot),'调用',a[2])
big=[r for r in R if r.get('ctx_max',0)>200000]
tok=lambda r:r.get('cache_read',0)+r.get('cache_write',0)+r.get('out',0)
print('>200K 会话',len(big),'占token %.0f%%'%(100*sum(map(tok,big))/sum(map(tok,R))),'会话总数',len(R))
c0=sorted(r['ctx_first'] for r in R if r.get('ctx_first'));print('开场上下文中位',c0[len(c0)//2])
print('top8',[(r['title'][:24],round(tok(r)/1e8,2),r.get('ctx_max',0)//1000) for r in sorted(R,key=tok,reverse=True)[:8]])
# 用户固定话术、测试命令
u=json.load(open(S+'/usr.json'))
print('固定授权话术',sum('按照最佳实践' in x[3] for x in u),'含全部授权',sum('全部授权' in x[3] for x in u),'/',len(u))
since=dt.datetime.fromisoformat('2026-12-27T00:00:00+11:00');T=lambda s:dt.datetime.fromisoformat(s.replace('Z','+00:00'))
dur=C.Counter();cnt=C.Counter();slow=[];seen=set();commitfail=0;commits=0;fail_txt=C.Counter()
for f in glob.glob(os.path.expanduser('~/.claude/projects/*nanbanqiu*/*.jsonl')):
    if os.path.getmtime(f)<since.timestamp():continue
    pend={}
    for l in open(f,errors='replace'):
        try:o=json.loads(l)
        except:continue
        if o.get('type') not in('user','assistant') or 'timestamp' not in o or o.get('uuid') in seen:continue
        seen.add(o['uuid']);ts=T(o['timestamp'])
        if ts<since:continue
        co=(o.get('message') or {}).get('content')
        if not isinstance(co,list):continue
        for b in co:
            if b.get('type')=='tool_use' and b['name']=='Bash':pend[b['id']]=(ts,b['input'].get('command',''))
            elif b.get('type')=='tool_result' and b.get('tool_use_id') in pend:
                t0,c=pend.pop(b['tool_use_id']);s=(ts-t0).total_seconds()
                if s>3600:continue
                x=b.get('content');x=x if isinstance(x,str) else ' '.join(i.get('text','') for i in x or [] if isinstance(i,dict))
                for name,p in [('run_all',r'run_all'),('git commit',r'git[^|;&]* commit'),('git push',r'git[^|;&]* push'),('land_pr',r'land_pr'),('ci_wait',r'ci_wait'),('单个测试文件',r'node tests/(frontend|e2e|unit|pg)'),('sync_main',r'sync_main')]:
                    if re.search(p,c):
                        cnt[name]+=1;dur[name]+=s
                        if b.get('is_error'):fail_txt[name]+=1
                        break
print('命令 次数/小时/失败',[(k,cnt[k],round(v/3600,1),fail_txt[k]) for k,v in dur.most_common()])
