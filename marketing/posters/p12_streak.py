from lib import *  # 品牌常量和绘图工具，用法见 .claude/skills/nanbanqiu-poster/SKILL.md

META = dict(
    id=12, slug='streak', title='打卡', lines=['有人一起，', '打球就成了习惯。'],
    style=['信息图'], tone='深色', demo=True,
    concept='类似 GitHub 的打卡热力图，周末最亮，最新一格是一颗发光的球；下面一张下一场球局小卡片',
    use='讲坚持打球、长期习惯',
)


def svg():
    random.seed(42)
    cols,rows,cs,gap=13,7,40,9
    gw=cols*cs+(cols-1)*gap; x0=(W-gw)//2; y0=560
    cc=["#12301F","#2E6B4A","#7FB83A","#C6EA3D"]
    cells=''; last=None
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
            cells+=f'<rect x="{x}" y="{y}" width="{cs}" height="{cs}" rx="10" fill="{cc[lvl]}" opacity="{.45 if fut else 1}"/>'
            if c==cols-1 and r==2: last=(x+cs/2,y+cs/2)
    gh=rows*cs+(rows-1)*gap; gx1=x0+gw
    marks=''.join(f'<text x="{x0+c*(cs+gap)}" y="{y0-18}" font-family="{SANS}" font-size="16" fill="#fff" opacity=".4" letter-spacing="3">{t}</text>' for c,t in ((0,"8月"),(4,"9月"),(9,"10月")))
    leg=''.join(f'<rect x="{gx1-4*18+i*18}" y="{y0+gh+28}" width="12" height="12" rx="4" fill="{c}"/>' for i,c in enumerate(cc))
    cx0=x0; cw=gw
    body=f'''
<defs><radialGradient id="bg12" cx="50%" cy="35%" r="90%"><stop offset="0" stop-color="#0E3A2B"/><stop offset="1" stop-color="#05140E"/></radialGradient></defs>
<rect width="{W}" height="{H}" fill="url(#bg12)"/>
<g transform="translate(0 -44)">
<text x="540" y="318" text-anchor="middle" font-family="{SERIF}" font-weight="700" font-size="66" letter-spacing="4" fill="#F7EBD6">有人一起，</text>
<text x="540" y="410" text-anchor="middle" font-family="{SERIF}" font-weight="700" font-size="66" letter-spacing="4" fill="#C6EA3D">打球就成了习惯。</text>
{marks}{cells}
<circle cx="{last[0]}" cy="{last[1]}" r="36" fill="#C6EA3D" opacity=".35" filter="url(#bl14)"/>
{ball('hm',last[0],last[1],24,-22)}
<text x="{x0}" y="{y0+gh+40}" font-family="{SANS}" font-size="16" fill="#fff" opacity=".45" letter-spacing="3">每个亮点，都是一场球</text>
{leg}
<g transform="translate({x0} 1006)">
 <rect width="{cw}" height="92" rx="24" fill="#fff" opacity=".06"/>
 <rect x=".5" y=".5" width="{cw-1}" height="91" rx="23.5" fill="none" stroke="#fff" stroke-opacity=".14"/>
 <text x="32" y="46" font-family="{SERIF}" font-weight="700" font-size="28" fill="#F7EBD6" letter-spacing="2">周六</text>
 <text x="33" y="72" font-family="{SANS}" font-size="16" fill="#C6EA3D" letter-spacing="3">09:00</text>
 <line x1="118" y1="26" x2="118" y2="66" stroke="#fff" stroke-opacity=".16"/>
 <text x="146" y="43" font-family="{SANS}" font-size="22" font-weight="700" fill="#fff" letter-spacing="2">双打 · 缺 1 人</text>
 <text x="146" y="70" font-family="{SANS}" font-size="16" fill="#fff" opacity=".55" letter-spacing="2">水平接近 · 离你 3 km</text>
 <rect x="{cw-124}" y="26" width="92" height="40" rx="20" fill="#C6EA3D"/>
 <text x="{cw-78}" y="53" text-anchor="middle" font-family="{SANS}" font-size="17" font-weight="700" fill="#0B3B2A" letter-spacing="3">加入</text>
</g>
</g>
<text x="540" y="1200" text-anchor="middle" font-family="{SANS}" font-size="20" fill="#fff" opacity=".65" letter-spacing="6">来南伴球，找到附近的球搭子</text>
{wordmark(1272,"#fff",sub=False)}
{grain(.18)}'''
    return page(body)
