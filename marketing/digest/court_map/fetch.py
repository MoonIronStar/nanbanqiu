# 下载 OpenFreeMap z11 瓦片并用纯标准库解码 MVT → <工作目录>/melb_wide.json（python3 fetch.py <工作目录>）
import json,math,os,gzip,subprocess,struct,sys
S=sys.argv[1]; Z=11; BB=(144.45,-38.36,145.50,-37.42)
os.makedirs(S+'/tiles',exist_ok=True)
def curl(u,o=None):
    a=['curl','-sS','-f','-m','60','-A','nbq-poster/1.0',u]+(['-o',o] if o else [])
    return subprocess.check_output(a)
tpl=json.loads(curl('https://tiles.openfreemap.org/planet'))['tiles'][0]
def tx(l): return int((l+180)/360*2**Z)
def ty(a): return int((1-math.asinh(math.tan(math.radians(a)))/math.pi)/2*2**Z)
def var(b,i):
    r=s=0
    while True:
        c=b[i];i+=1;r|=(c&127)<<s;s+=7
        if c<128: return r,i
def fields(b):
    i=0
    while i<len(b):
        k,i=var(b,i);f,w=k>>3,k&7
        if w==0: v,i=var(b,i)
        elif w==2: n,i=var(b,i);v=b[i:i+n];i+=n
        elif w==5: v=b[i:i+4];i+=4
        elif w==1: v=b[i:i+8];i+=8
        yield f,v
def packed(b):
    i=0
    while i<len(b):
        v,i=var(b,i);yield v
def value(b):
    for f,v in fields(b):
        if f==1: return v.decode('utf8')
        if f==2: return struct.unpack('<f',v)[0]
        if f==3: return struct.unpack('<d',v)[0]
        return v
def geom(cmds,x,y,ext):
    n=2**Z;parts=[];cur=[];px=py=0;i=0
    def ll(a,c):
        fx=(x+a/ext)/n;fy=(y+c/ext)/n
        return [round(fx*360-180,5),round(math.degrees(math.atan(math.sinh(math.pi*(1-2*fy)))),5)]
    while i<len(cmds):
        c=cmds[i];i+=1;cid,cnt=c&7,c>>3
        if cid==7:
            if cur: cur.append(cur[0])
            continue
        for _ in range(cnt):
            dx,dy=cmds[i],cmds[i+1];i+=2
            px+=(dx>>1)^-(dx&1);py+=(dy>>1)^-(dy&1)
            if cid==1:
                if cur: parts.append(cur)
                cur=[]
            cur.append(ll(px,py))
    if cur: parts.append(cur)
    return parts
out={k:[] for k in ('water','river','green','m','t','p','s','r','rail','places')}
total=0;cnt=0
for x in range(tx(BB[0]),tx(BB[2])+1):
  for y in range(ty(BB[3]),ty(BB[1])+1):
    p=f'{S}/tiles/{Z}_{x}_{y}.pbf'
    if not os.path.exists(p): curl(tpl.format(z=Z,x=x,y=y),p)
    b=open(p,'rb').read();total+=len(b);cnt+=1
    if b[:2]==b'\x1f\x8b': b=gzip.decompress(b)
    for f,layer in fields(b):
        if f!=3: continue
        name='';feats=[];keys=[];vals=[];ext=4096
        for g,v in fields(layer):
            if g==1: name=v.decode()
            elif g==2: feats.append(v)
            elif g==3: keys.append(v.decode())
            elif g==4: vals.append(value(v))
            elif g==5: ext=v
        if name not in ('water','waterway','park','landcover','transportation','place'): continue
        for ft in feats:
            tags=[];t=0;cm=[]
            for g,v in fields(ft):
                if g==2: tags=list(packed(v))
                elif g==3: t=v
                elif g==4: cm=list(packed(v))
            pr={keys[tags[i]]:vals[tags[i+1]] for i in range(0,len(tags),2)}
            c=pr.get('class');parts=geom(cm,x,y,ext)
            if name=='water': out['water'].append(parts)
            elif name=='waterway' and c in ('river','canal'): out['river']+=parts
            elif name=='park' and t==3: out['green'].append(parts)
            elif name=='landcover' and c in ('wood','grass') and t==3: out['green'].append(parts)
            elif name=='transportation':
                k={'motorway':'m','trunk':'t','primary':'p','secondary':'s','tertiary':'r','rail':'rail'}.get(c)
                if k and t==2: out[k]+=parts
            elif name=='place' and c in ('city','town','suburb') and parts:
                out['places'].append([pr.get('name:latin') or pr.get('name'),c,pr.get('rank',99),parts[0][0]])
json.dump(out,open(S+'/melb_wide.json','w'),separators=(',',':'))
print(cnt,'tiles',total//1024,'KB',{k:len(v) for k,v in out.items()})
