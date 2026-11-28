from lib import *  # 品牌常量和绘图工具，用法见 .claude/skills/nanbanqiu-poster/SKILL.md

META = dict(
    id=12, slug='streak', title='打卡', lines=['有人一起，', '打球就成了习惯。'],
    style=['信息图'], tone='深色', demo=True,
    concept='类似 GitHub 的打卡热力图，周末最亮，最新一格是一颗发光的球；下面一张下一场球局小卡片',
    use='讲坚持打球、长期习惯',
)


def svg():
    random.seed(42)
    cols,rows,cs,gap=13,7,46,10
    gw=cols*cs+(cols-1)*gap; x0=(W-gw)//2; y0=430
    cc=["#12301F","#2E6B4A","#7FB83A","#C6EA3D"]
    cells=''; last=None
    import base64,os
    ico=base64.b64encode(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','icons','icon.svg'),'rb').read()).decode()
    for c in range(cols):
        for r in range(rows):
            fut = c==cols-1 and r>3
            if fut: lvl=0
            else:
                p=random.random()
                if r>=5: lvl = 3 if p<.45 else (2 if p<.7 else (1 if p<.8 else 0))
                else: lvl = 2 if p<.12 else (1 if p<.25 else 0)
                if c<2: lvl=max(0,lvl-1)
            x=x0+c*(cs+gap); y=y0+r*(cs+gap)
            if c==cols-1 and r==6: continue
            if c==cols-1 and r==5:
                nx,ny=x+cs/2,y+cs/2
                cells+=f'<rect x="{x}" y="{y}" width="{cs}" height="{cs}" rx="11" fill="#C6EA3D" opacity=".16"/><rect x="{x+1}" y="{y+1}" width="{cs-2}" height="{cs-2}" rx="10" fill="none" stroke="#C6EA3D" stroke-width="2.4" stroke-dasharray="6 6"/>'
                continue
            cells+=f'<rect x="{x}" y="{y}" width="{cs}" height="{cs}" rx="11" fill="{cc[lvl]}" opacity="{.45 if fut else 1}"/>'
            if c==cols-1 and r==2: last=(x+cs/2,y+cs/2)
    if not last: last=(x0+12*(cs+gap)+cs/2,y0+2*(cs+gap)+cs/2)
    gh=rows*cs+(rows-1)*gap; gx1=x0+gw
    marks=''.join(f'<text x="{x0+c*(cs+gap)}" y="{y0-18}" font-family="{SANS}" font-size="16" fill="#fff" opacity=".4" letter-spacing="3">{t}</text>' for c,t in ((0,"8月"),(4,"9月"),(9,"10月")))
    rowl=''.join(f'<text x="{x0-16}" y="{y0+r*(cs+gap)+30}" text-anchor="end" font-family="{SANS}" font-size="16" fill="#fff" opacity=".35">{t}</text>' for r,t in ((0,'一'),(2,'三'),(4,'五'),(6,'日')))
    leg=''.join(f'<rect x="{gx1-4*18+i*18}" y="{y0+gh+28}" width="12" height="12" rx="4" fill="{c}"/>' for i,c in enumerate(cc))
    cx0=x0; cw=gw
    body=f'''
<defs><radialGradient id="bg12" cx="50%" cy="35%" r="90%"><stop offset="0" stop-color="#0E3A2B"/><stop offset="1" stop-color="#05140E"/></radialGradient></defs>
<rect width="{W}" height="{H}" fill="url(#bg12)"/>
<g transform="translate(0 0)">
<text x="540" y="200" text-anchor="middle" font-family="{SERIF}" font-weight="700" font-size="54" letter-spacing="4" fill="#F7EBD6">有人一起，</text>
<text x="540" y="272" text-anchor="middle" font-family="{SERIF}" font-weight="700" font-size="54" letter-spacing="4" fill="#C6EA3D">打球就成了习惯。</text>
{marks}{rowl}{cells}
<defs><linearGradient id="th12" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C6EA3D" stop-opacity=".85"/><stop offset="1" stop-color="#C6EA3D" stop-opacity=".25"/></linearGradient></defs>
<rect x="{nx-1}" y="{ny+cs/2+6}" width="2" height="{912-(ny+cs/2+6)}" fill="url(#th12)"/>
<circle cx="{nx}" cy="912" r="5" fill="#C6EA3D"/><circle cx="{nx}" cy="912" r="12" fill="#C6EA3D" opacity=".3" filter="url(#bl6)"/>
<circle cx="{last[0]}" cy="{last[1]}" r="44" fill="#C6EA3D" opacity=".4" filter="url(#bl14)"/>
{ball('hm',last[0],last[1],28,-22)}
<text x="{x0}" y="{y0+gh+40}" font-family="{SANS}" font-size="16" fill="#fff" opacity=".45" letter-spacing="3">每个亮点，都是一场球</text>
<g transform="translate(150 912)">
 <ellipse cx="390" cy="146" rx="330" ry="16" fill="#000" opacity=".35" filter="url(#bl14)"/>
 <rect width="780" height="132" rx="32" fill="#17402F"/>
 <rect width="780" height="132" rx="32" fill="#fff" opacity=".09"/>
 <rect x=".5" y=".5" width="779" height="131" rx="31.5" fill="none" stroke="#fff" stroke-opacity=".22"/>
 <clipPath id="ic12"><rect x="28" y="22" width="34" height="34" rx="8"/></clipPath>
 <image href="data:image/svg+xml;base64,{ico}" x="28" y="22" width="34" height="34" clip-path="url(#ic12)"/>
 <text x="76" y="46" font-family="{SANS}" font-size="16" font-weight="500" fill="#F7EBD6" opacity=".75" letter-spacing="3">南伴球</text>
 <text x="752" y="46" text-anchor="end" font-family="{SANS}" font-size="15" fill="#fff" opacity=".45" letter-spacing="2">现在</text>
 <text x="30" y="90" font-family="{SANS}" font-size="28" font-weight="700" fill="#fff" letter-spacing="1.5">周六 09:00 · 双打 · 缺 1 人</text>
 <text x="30" y="118" font-family="{SANS}" font-size="17" fill="#fff" opacity=".6" letter-spacing="1.5">水平接近 · 离你 3 km · 点一下就能申请</text>
</g>
<line x1="330" y1="1138" x2="372" y2="1138" stroke="#C6EA3D" stroke-opacity=".6"/><line x1="708" y1="1138" x2="750" y2="1138" stroke="#C6EA3D" stroke-opacity=".6"/>
<text x="540" y="1146" text-anchor="middle" font-family="{SANS}" font-size="19" fill="#fff" opacity=".7" letter-spacing="5">来南伴球，找到附近的球搭子</text>
{wordmark(1250,"#fff",sub=False)}
{grain(.18)}'''
    return page(body)
