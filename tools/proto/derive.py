"""整页单文件原型的派生框架（#992 v1–v67 沉淀）：从上一版生成新一版，锚点不唯一就停，不会悄悄改错。

派生脚本（每版一个，十几行，放会话笔记目录，不进原型目录）：
    import sys; sys.path.insert(0, '<仓库>/tools/proto'); from derive import Proto
    p = Proto('docs/prototypes/网球日志_v66_书写.html', 67, '合并')  # → 同目录 网球日志_v67_合并.html，旧版不动
    p.bump()                          # <title> 和 localStorage 键里的 v66 → v67（file:// 下各版共用存储，不换会串数据）；提示同步同系列场景清单
    p.R('旧串', '新串')                 # 断言式替换：旧串必须恰好出现 n 次（默认 1）
    p.block('/* 记录 */\\nfunction gameCard', 'function trail(', '新代码')  # 区间 [头, 尾)；锚点带下一行，免得撞上同名注释
    p.merge_css()                     # 合并末尾追加的覆盖层；之后改原规则，不再追加
    p.save('v67：一句话说明')            # 写 proto-note、node --check 每段脚本、核对体积，没过不落盘
命令行：
    python3 tools/proto/derive.py merge 旧.html 新.html   只合并样式（验收：node tools/proto/proto.mjs diff）
    python3 tools/proto/derive.py check 页.html           对页里每段脚本跑 node --check
"""
import os, re, subprocess, sys, tempfile


def die(msg):
    sys.exit('derive: ' + msg)


def check_scripts(html):
    """抽出每段内联脚本跑 node --check：同名 const、少一个 } 会让整页空白，截图不一定看得出。"""
    bad = []
    for i, (attrs, code) in enumerate(re.findall(r'<script([^>]*)>(.*?)</script>', html, re.S)):
        if 'src=' in attrs or 'json' in attrs:
            continue
        ext = '.mjs' if 'module' in attrs else '.js'
        with tempfile.NamedTemporaryFile('w', suffix=ext, delete=False, encoding='utf8') as f:
            f.write(code)
        r = subprocess.run(['node', '--check', f.name], capture_output=True, text=True)
        os.unlink(f.name)
        if r.returncode:
            bad.append(f'第 {i + 1} 段脚本：' + r.stderr.strip().splitlines()[-1])
    return bad


class Proto:
    def __init__(self, src, ver, name):
        self.src = os.path.abspath(src)
        m = re.match(r'(.+)_v(\d+)_[^/]*\.html$', os.path.basename(self.src))
        if not m:
            die('文件名要是 {系列}_v{号}_{版本名}.html：' + self.src)
        self.series, self.old, self.ver = m[1], int(m[2]), int(ver)
        self.out = os.path.join(os.path.dirname(self.src), f'{self.series}_v{self.ver}_{name}.html')
        if os.path.exists(self.out):
            die('新文件已存在（每版新文件，不覆盖）：' + self.out)
        self.s = open(self.src, encoding='utf8').read()
        self.merged = False

    def R(self, a, b, n=1):
        c = self.s.count(a)
        if c != n:
            die(f'锚点出现 {c} 次（要 {n}）：{a[:90]!r}')
        self.s = self.s.replace(a, b)

    def block(self, start, end, new):
        """把 [start, end) 换成 new；两个锚点都必须唯一。"""
        for a in (start, end):
            if self.s.count(a) != 1:
                die(f'区间锚点出现 {self.s.count(a)} 次：{a[:90]!r}')
        i, j = self.s.index(start), self.s.index(end)
        if j <= i:
            die('区间尾在头前面')
        self.s = self.s[:i] + new + self.s[j:]

    def bump(self):
        o, v = f'v{self.old}', f'v{self.ver}'
        t = re.search(r'<title>.*?</title>', self.s, re.S)
        if not t or o not in t[0]:
            die(f'<title> 里没有 {o}')
        self.s = self.s.replace(t[0], t[0].replace(o, v), 1)
        self.s, k = re.subn(rf"(['\"][\w-]*_){o}(['\"])", rf'\g<1>{v}\2', self.s)
        print(f'bump: title + {k} 个存储键 {o} → {v}' + ('（没找到存储键：页面不存数据就没事）' if not k else ''))
        self.scenario_hint()

    def scenario_hint(self):
        """场景清单跟原型走（#1116 第 2 条）：{系列}/场景.mjs，proto.mjs test / diff 不给清单时用它。"""
        d = os.path.dirname(self.out)
        c = [os.path.join(d, self.series, '场景.mjs')] + ([os.path.join(d, '场景.mjs')] if os.path.basename(d) == self.series else [])
        f = next((x for x in c if os.path.exists(x)), None)
        if f:
            print(f'场景清单：{f}——这版改了选择器 / 状态 / 禁用词就同步改它（只改差异），proto.mjs test 不给清单时用它')
        else:
            print(f'场景清单：还没有 {c[0]}——复制 tools/proto/example_scenario.mjs 过去改选择器，之后每版只同步差异')

    def merge_css(self):
        before = self.s.index('</style>') - self.s.index('<style>')
        self.s, dead = merge(self.s)
        print(f'merge_css: 样式 {before} → {self.s.index("</style>") - self.s.index("<style>")} 字符，删失效选择器 {len(dead)} 个')
        self.merged = True

    def save(self, note):
        if self.s.count('<style>') > 1:
            print('提示：有多段 <style>，merge_css 只处理第一段')
        meta = f'<meta name="proto-note" content="{note}">'
        self.s, k = re.subn(r'<meta name="proto-note" content="[^"]*">', meta, self.s)
        if not k:
            self.R('</title>', '</title>\n' + meta)
        bad = check_scripts(self.s)
        if bad:
            die('脚本语法不过，没写文件：\n  ' + '\n  '.join(bad))
        strip = lambda h: len(re.sub(r'<style>.*?</style>', '', h, flags=re.S))
        old = open(self.src, encoding='utf8').read()
        if strip(self.s) < strip(old) * 0.9:
            die(f'样式以外缩了 {strip(old)} → {strip(self.s)} 字符（区间锚点删多了？v57 踩过），没写文件')
        open(self.out, 'w', encoding='utf8').write(self.s)
        print(f'写出 {self.out}（{len(old)} → {len(self.s)} 字符）' + ('；合并过样式，先跑 proto.mjs diff 到 0 处不同' if self.merged else ''))


# ---------- 合并末尾追加的 CSS 覆盖层（原 docs/prototypes/看球/工具/合并样式.py，看球 v25 / 手帐 v67 用过） ----------
# 删无效声明、页面和脚本里没出现过的类 / id、被后文同选择器盖掉的声明；只在「中间没有同权重规则碰同一属性」时
# 把后写的挪回最早出现处（层叠结果不变）。merge(整页html) -> (新html, 删掉的失效选择器列表)
import re

def split(s,sep):
    out,d,q,cur=[],0,'',''
    for c in s:
        if q:
            if c==q: q=''
        elif c in '"\'': q=c
        elif c in '([': d+=1
        elif c in ')]': d-=1
        elif c==sep and d==0: out.append(cur); cur=''; continue
        cur+=c
    out.append(cur); return [x.strip() for x in out if x.strip()]

def blocks(css):
    i,n=0,len(css)
    while i<n:
        j=css.find('{',i)
        if j<0: break
        d,k=1,j+1
        while d:
            d+={'{':1,'}':-1}.get(css[k],0); k+=1
        yield css[i:j].strip(),css[j+1:k-1]; i=k

BOX=lambda p:{f'{p}-{s}' for s in ('top','right','bottom','left')}
SH={'padding':BOX('padding'),'margin':BOX('margin'),
 'background':{'background-color','background-image'},
 'border':BOX('border')|{'border-color','border-width','border-style'}|{f'border-{s}-{k}' for s in ('top','right','bottom','left') for k in ('color','width','style')},
 'font':{'font-size','font-weight','font-family','line-height','font-style'},
 'flex':{'flex-basis','flex-grow','flex-shrink'},'gap':{'row-gap','column-gap'},
 'animation':{'animation-delay','animation-duration','animation-name'}}
for s in ('top','right','bottom','left'): SH['border-'+s]={f'border-{s}-{k}' for k in ('color','width','style')}
covers=lambda q,p:q==p or p in SH.get(q,())
def family(p):
    if p.startswith('--'): return p
    return {'line':'font','row':'gap','column':'gap','grid':'grid'}.get(p.split('-')[0],p.split('-')[0])

def spec(sel):
    a=b=c=0
    def fn(m):
        nonlocal a,b,c
        if m[1]!='where':
            x=max((spec(s) for s in split(m[2],',')),default=(0,0,0)); a+=x[0];b+=x[1];c+=x[2]
        return ' '
    sel=re.sub(r':(not|has|is|where)\(((?:[^()]|\([^()]*\))*)\)',fn,sel)
    sel,k=re.subn(r'\[[^\]]*\]',' ',sel); b+=k
    sel,k=re.subn(r'::[\w-]+',' ',sel); c+=k
    sel,k=re.subn(r'#[\w-]+',' ',sel); a+=k
    sel,k=re.subn(r'\.[\w-]+',' ',sel); b+=k
    sel,k=re.subn(r':[\w-]+(\([^)]*\))?',' ',sel); b+=k
    c+=len(re.findall(r'(?<![\w-])[a-zA-Z][\w-]*',sel))
    return (a,b,c)

def parse(css):
    atoms,frames=[],{}
    def walk(css,media):
        for head,body in blocks(css):
            if head.startswith('@media'): walk(body,head)
            elif head.startswith('@keyframes'): frames[head]=body
            elif head.startswith('@'): raise SystemExit('不认识 '+head)
            else:
                decls=[]
                for d in split(body,';'):
                    p,v=d.split(':',1); p,v=p.strip(),v.strip()
                    if p=='font' and v.endswith(' inherit'): continue   # 浏览器本来就丢掉
                    decls.append((p,v))
                for s in split(head,','): atoms.append({'m':media,'s':s,'d':list(decls)})
    walk(re.sub(r'/\*.*?\*/','',css,flags=re.S),'')
    return atoms,frames

def merge(html):
    a,b=html.index('<style>')+7,html.index('</style>')
    css,rest=html[a:b],html[:a]+html[b:]
    atoms,frames=parse(css)
    # 1 失效选择器：类名 / id 在页面和脚本里一次都没写过
    used=set()
    for s in re.findall(r'class(?:Name)?\s*=\s*\\?["\']([^"\'<>]*)',rest): used.update(s.split())
    quoted=set()
    for s in re.findall(r"'([^'\n]*)'|\"([^\"\n]*)\"|`([^`]*)`",rest): quoted.update(re.findall(r'[\w-]+',' '.join(s)))
    ids=set(re.findall(r'\bid="([\w-]+)"',rest))|set(re.findall(r"\.id\s*=\s*'([\w-]+)'",rest))
    dead=[]
    def alive(x):
        t=re.sub(r':not\([^)]*\)|\[[^\]]*\]','',x['s'])
        ok=all(c in used or c in quoted for c in re.findall(r'\.([A-Za-z_][\w-]*)',t)) and all(i in ids for i in re.findall(r'#([\w-]+)',t))
        if not ok: dead.append(x['s'])
        return ok
    atoms=[x for x in atoms if alive(x)]
    # 2 被后文盖掉的声明
    later={}
    for x in reversed(atoms):
        kept=[]
        seen=later.setdefault(x['s'],[])
        for p,v in reversed(x['d']):
            imp='!important' in v
            if not any(m in ('',x['m']) and covers(q,p) and (qi or not imp) for m,q,qi in seen):
                kept.append((p,v)); seen.append((x['m'],p,imp))
        x['d']=kept[::-1]
    atoms=[x for x in atoms if x['d']]
    # 3 挪回最早处
    for x in atoms: x['sp']=spec(x['s'])
    out=[]
    for x in atoms:
        home=next((i for i in range(len(out)-1,-1,-1) if out[i]['m']==x['m'] and out[i]['s']==x['s']),None)
        if home is not None:
            left=[]
            for p,v in x['d']:
                clash=any(o['sp']==x['sp'] and any(family(q)==family(p) or q=='all' for q,_ in o['d']) for o in out[home+1:])
                (left if clash else out[home]['d']).append((p,v))
            x['d']=left
        if x['d']: out.append(x)
    # 4 输出：相邻同声明并成一组选择器，相邻同媒体并成一块
    lines,media,i=[],'',0
    while i<len(out):
        x=out[i]; sels=[x['s']]; i+=1
        while i<len(out) and out[i]['m']==x['m'] and out[i]['d']==x['d'] and '::-webkit' not in out[i]['s']+x['s']:
            sels.append(out[i]['s']); i+=1
        if x['m']!=media:
            if media: lines.append('}')
            media=x['m']
            if media: lines.append(media+'{')
        lines.append(','.join(sels)+'{'+';'.join(f'{p}:{v}' for p,v in x['d'])+'}')
    if media: lines.append('}')
    lines+=[h+'{'+v+'}' for h,v in frames.items()]
    return html[:a]+'\n'+'\n'.join(lines)+'\n'+html[b:],sorted(set(dead))


if __name__ == '__main__':
    a = sys.argv[1:]
    if len(a) == 3 and a[0] == 'merge':
        h, dead = merge(open(a[1], encoding='utf8').read())
        bad = check_scripts(h)
        if bad:
            die('\n'.join(bad))
        open(a[2], 'w', encoding='utf8').write(h)
        print('删掉的失效选择器：', ' '.join(dead) or '无')
    elif len(a) == 2 and a[0] == 'check':
        bad = check_scripts(open(a[1], encoding='utf8').read())
        print('\n'.join(bad) or '脚本语法都过')
        sys.exit(1 if bad else 0)
    else:
        print(__doc__)
        sys.exit(2)
