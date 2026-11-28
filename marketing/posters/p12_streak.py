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
    cols,rows,cs,gap=15,7,64,12; pitch=cs+gap
    x0=-34; y0=378
    cc=["#12301F","#2E6B4A","#7FB83A","#C6EA3D"]
    cells=''; ball_at=None
    for c in range(cols):
        for r in range(rows):
            p=random.random(); t=c/(cols-1)
            if r>=5: lvl = 3 if p<.45 else (2 if p<.7 else (1 if p<.8 else 0))
            else: lvl = 2 if p<.12 else (1 if p<.25 else 0)
            if c<2: lvl=max(0,lvl-1)
            x=x0+c*pitch; y=y0+r*pitch
            if c==13 and r==2: ball_at=(x+cs/2,y+cs/2); continue
            cells+=f'<rect x="{x}" y="{y}" width="{cs}" height="{cs}" rx="16" fill="{cc[lvl]}"/>'
    gh=rows*pitch
    body=f'''
<defs>
<radialGradient id="bg12" cx="50%" cy="38%" r="90%"><stop offset="0" stop-color="#0E3A2B"/><stop offset="1" stop-color="#05140E"/></radialGradient>
<linearGradient id="fd12" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset=".25" stop-color="#fff"/><stop offset=".9" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>
<mask id="mk12"><rect x="0" y="{y0-40}" width="{W}" height="{gh+80}" fill="url(#fd12)"/></mask>
<clipPath id="ic12"><rect x="30" y="24" width="38" height="38" rx="9"/></clipPath>
</defs>
<rect width="{W}" height="{H}" fill="url(#bg12)"/>
<text x="84" y="196" font-family="{SERIF}" font-weight="700" font-size="60" letter-spacing="3" fill="#F7EBD6">有人一起，</text>
<text x="84" y="276" font-family="{SERIF}" font-weight="700" font-size="60" letter-spacing="3" fill="#C6EA3D">打球就成了习惯。</text>
<g font-family="{SANS}" font-size="19" fill="#F7EBD6" opacity=".6" letter-spacing="4">
<text x="{x0+1*pitch}" y="{y0-24}">8月</text><text x="{x0+5*pitch}" y="{y0-24}">9月</text><text x="{x0+10*pitch}" y="{y0-24}">10月</text></g>
<g mask="url(#mk12)">{cells}
<circle cx="{ball_at[0]}" cy="{ball_at[1]}" r="52" fill="#C6EA3D" opacity=".4" filter="url(#bl14)"/>
{ball('hm',ball_at[0],ball_at[1],31,-22)}</g>
<g transform="translate(84 866)">
 <ellipse cx="456" cy="150" rx="400" ry="22" fill="#000" opacity=".55" filter="url(#bl28)"/>
 <rect width="912" height="140" rx="34" fill="#123B2B"/>
 <rect x=".5" y=".5" width="911" height="139" rx="33.5" fill="none" stroke="#fff" stroke-opacity=".2"/>
 <image href="data:image/svg+xml;base64,{ico}" x="30" y="24" width="38" height="38" clip-path="url(#ic12)"/>
 <text x="82" y="50" font-family="{SANS}" font-size="17" font-weight="500" fill="#F7EBD6" opacity=".75" letter-spacing="3">南伴球</text>
 <text x="882" y="50" text-anchor="end" font-family="{SANS}" font-size="16" fill="#fff" opacity=".45" letter-spacing="2">现在</text>
 <text x="32" y="98" font-family="{SANS}" font-size="30" font-weight="700" fill="#fff" letter-spacing="1.5">周六 09:00 · 双打 · 缺 1 人</text>
 <text x="32" y="126" font-family="{SANS}" font-size="18" fill="#fff" opacity=".6" letter-spacing="1.5">水平接近 · 离你 3 km · 点一下就能申请</text>
</g>
<text x="540" y="1128" text-anchor="middle" font-family="{SANS}" font-size="21" fill="#F7EBD6" opacity=".8" letter-spacing="7">来南伴球，找到附近的球搭子</text>
{wordmark(1250,"#fff",sub=False)}
{grain(.18)}'''
    return page(body)
