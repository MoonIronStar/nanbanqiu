from lib import *  # 品牌常量和绘图工具，用法见 .claude/skills/nanbanqiu-poster/SKILL.md

META = dict(
    id=12, slug='streak', title='打卡', lines=['有人一起，', '打球就成了习惯。'],
    style=['信息图'], tone='深色', demo=True,
    concept='类似 GitHub 的打卡热力图，周末最亮，最新一格是一颗发光的球；下面一张下一场球局小卡片',
    use='讲坚持打球、长期习惯',
)


def svg():
    import base64, os
    random.seed(42)
    ico=base64.b64encode(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','icons','icon.svg'),'rb').read()).decode()
    cols,rows,cs,gap=13,7,46,10; pitch=cs+gap
    gw=cols*pitch-gap; x0=(W-gw)//2; y0=438
    cc=["#12301F","#2E6B4A","#7FB83A","#C6EA3D"]
    cells=''; ball_at=None
    for c in range(cols):
        for r in range(rows):
            fut = c==cols-1 and r>3
            if fut: lvl=0
            else:
                p=random.random()
                if r>=5: lvl = 3 if p<.45 else (2 if p<.7 else (1 if p<.8 else 0))
                else: lvl = 2 if p<.12 else (1 if p<.25 else 0)
                if c<2: lvl=max(0,lvl-1)
            x=x0+c*pitch; y=y0+r*pitch
            if c==cols-1 and r==2: ball_at=(x+cs/2,y+cs/2); continue
            cells+=f'<rect x="{x}" y="{y}" width="{cs}" height="{cs}" rx="12" fill="{cc[lvl]}" opacity="{.5 if fut else 1}"/>'
    months=''.join(f'<text x="{x0+c*pitch}" y="{y0-20}">{t}</text>' for c,t in ((0,"8月"),(4,"9月"),(9,"10月")))
    rowl=''.join(f'<text x="{x0-18}" y="{y0+r*pitch+cs/2+6}" text-anchor="end">{t}</text>' for r,t in ((0,"一"),(2,"三"),(4,"五"),(6,"日")))
    gb=y0+rows*pitch-gap
    cy=gb+78; cardy=cy+66
    body=f'''
<defs>
<radialGradient id="bg12" cx="50%" cy="38%" r="90%"><stop offset="0" stop-color="#0E3A2B"/><stop offset="1" stop-color="#05140E"/></radialGradient>
<linearGradient id="cd12" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1B4B38"/><stop offset="1" stop-color="#123B2B"/></linearGradient>
<clipPath id="ic12"><rect x="26" y="22" width="36" height="36" rx="9"/></clipPath>
</defs>
<rect width="{W}" height="{H}" fill="url(#bg12)"/>
<g font-family="{SERIF}" font-weight="700" font-size="54" letter-spacing="3" text-anchor="middle">
 <text x="541" y="214" fill="#F7EBD6">有人一起，</text>
 <text x="541" y="288" fill="#C6EA3D">打球就成了习惯。</text>
</g>
<g font-family="{SANS}" font-size="17" fill="#F7EBD6" opacity=".55" letter-spacing="4">{months}</g>
<g font-family="{SANS}" font-size="16" fill="#fff" opacity=".4">{rowl}</g>
{cells}
<circle cx="{ball_at[0]}" cy="{ball_at[1]}" r="42" fill="#C6EA3D" opacity=".4" filter="url(#bl14)"/>
{ball('hm',ball_at[0],ball_at[1],27,-22)}
<text x="543" y="{cy}" text-anchor="middle" font-family="{SANS}" font-size="21" fill="#F7EBD6" opacity=".88" letter-spacing="6">来南伴球，找到附近的球搭子</text>
<path d="M531 {cy+20} L540 {cy+28} L549 {cy+20}" fill="none" stroke="#C6EA3D" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
<g transform="translate({x0} {cardy})">
 <ellipse cx="{gw/2}" cy="152" rx="{gw/2-20}" ry="16" fill="#000" opacity=".4" filter="url(#bl14)"/>
 <rect width="{gw}" height="132" rx="32" fill="url(#cd12)"/>
 <rect x=".5" y=".5" width="{gw-1}" height="131" rx="31.5" fill="none" stroke="#fff" stroke-opacity=".2"/>
 <image href="data:image/svg+xml;base64,{ico}" x="26" y="22" width="36" height="36" clip-path="url(#ic12)"/>
 <text x="76" y="46" font-family="{SANS}" font-size="16" font-weight="500" fill="#F7EBD6" opacity=".75" letter-spacing="3">南伴球</text>
 <text x="{gw-26}" y="46" text-anchor="end" font-family="{SANS}" font-size="15" fill="#fff" opacity=".45" letter-spacing="2">现在</text>
 <text x="28" y="92" font-family="{SANS}" font-size="29" font-weight="700" fill="#fff" letter-spacing="1.5">周六 09:00 · 双打 · 缺 1 人</text>
 <text x="28" y="119" font-family="{SANS}" font-size="17" fill="#fff" opacity=".62" letter-spacing="1.5">水平接近 · 离你 3 km · 点一下就能申请</text>
</g>
{wordmark(1262,"#fff",sub=False)}
{grain(.18)}'''
    return page(body)
