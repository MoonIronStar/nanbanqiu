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
    for c in range(cols):
        for r in range(rows):
            fut = False
            if fut: lvl=0
            else:
                p=random.random(); t=c/(cols-1)
                if r>=5: lvl = 3 if p<.05+.85*t else (2 if p<.3+.62*t else (1 if p<.5+.48*t else 0))
                else: lvl = 3 if p<.5*t*t else (2 if p<.08+.4*t else (1 if p<.12+.55*t else 0))
            x=x0+c*(cs+gap); y=y0+r*(cs+gap)
            cells+=f'<rect x="{x}" y="{y}" width="{cs}" height="{cs}" rx="11" fill="{cc[lvl]}" opacity="{.45 if fut else 1}"/>'
            if c==cols-1 and r==5: last=(x+cs/2,y+cs/2)
    gh=rows*cs+(rows-1)*gap; gx1=x0+gw
    marks=''.join(f'<text x="{x0+c*(cs+gap)}" y="{y0-18}" font-family="{SANS}" font-size="16" fill="#fff" opacity=".4" letter-spacing="3">{t}</text>' for c,t in ((0,"8月"),(4,"9月"),(9,"10月")))
    leg=''.join(f'<rect x="{gx1-4*18+i*18}" y="{y0+gh+28}" width="12" height="12" rx="4" fill="{c}"/>' for i,c in enumerate(cc))
    cx0=x0; cw=gw
    body=f'''
<defs><radialGradient id="bg12" cx="50%" cy="35%" r="90%"><stop offset="0" stop-color="#0E3A2B"/><stop offset="1" stop-color="#05140E"/></radialGradient></defs>
<rect width="{W}" height="{H}" fill="url(#bg12)"/>
<g transform="translate(0 0)">
<text x="540" y="200" text-anchor="middle" font-family="{SERIF}" font-weight="700" font-size="54" letter-spacing="4" fill="#F7EBD6">有人一起，</text>
<text x="540" y="272" text-anchor="middle" font-family="{SERIF}" font-weight="700" font-size="54" letter-spacing="4" fill="#C6EA3D">打球就成了习惯。</text>
{marks}{cells}
<circle cx="{last[0]}" cy="{last[1]}" r="44" fill="#C6EA3D" opacity=".4" filter="url(#bl14)"/>
{ball('hm',last[0],last[1],28,-22)}
<text x="{x0}" y="{y0+gh+40}" font-family="{SANS}" font-size="16" fill="#fff" opacity=".45" letter-spacing="3">13 周，31 场，越打越亮</text>
{leg}
<g transform="translate(190 920)">
 <rect x="36" y="22" width="628" height="120" rx="28" fill="#fff" opacity=".035"/>
 <rect x="18" y="11" width="664" height="120" rx="29" fill="#fff" opacity=".055"/>
 <ellipse cx="350" cy="140" rx="300" ry="16" fill="#000" opacity=".35" filter="url(#bl14)"/>
 <rect width="700" height="132" rx="30" fill="#17402F"/>
 <rect width="700" height="132" rx="30" fill="#fff" opacity=".09"/>
 <rect x=".5" y=".5" width="699" height="131" rx="29.5" fill="none" stroke="#fff" stroke-opacity=".22"/>
 <rect x="28" y="24" width="30" height="30" rx="9" fill="#C6EA3D"/>
 <circle cx="40" cy="42" r="8" fill="#0B3B2A"/><circle cx="51" cy="31" r="4" fill="#0B3B2A"/>
 <text x="72" y="45" font-family="{SANS}" font-size="16" font-weight="500" fill="#F7EBD6" opacity=".75" letter-spacing="3">南伴球</text>
 <text x="672" y="45" text-anchor="end" font-family="{SANS}" font-size="15" fill="#fff" opacity=".45" letter-spacing="2">现在</text>
 <text x="30" y="88" font-family="{SANS}" font-size="27" font-weight="700" fill="#fff" letter-spacing="1.5">周六 09:00，双打缺你一个。</text>
 <text x="30" y="116" font-family="{SANS}" font-size="17" fill="#fff" opacity=".6" letter-spacing="1.5">3 位球友在等，水平接近，离你 3 km</text>
 <g font-family="{SANS}" font-size="14" font-weight="700" text-anchor="middle">
  <circle cx="530" cy="86" r="20" fill="#E8D5B0" stroke="#17402F" stroke-width="3"/><text x="530" y="91" fill="#0B3B2A">M</text>
  <circle cx="566" cy="86" r="20" fill="#9CCB86" stroke="#17402F" stroke-width="3"/><text x="566" y="91" fill="#0B3B2A">J</text>
  <circle cx="602" cy="86" r="20" fill="#F2B134" stroke="#17402F" stroke-width="3"/><text x="602" y="91" fill="#0B3B2A">S</text>
  <circle cx="644" cy="86" r="20" fill="none" stroke="#C6EA3D" stroke-width="2" stroke-dasharray="4 4"/><text x="644" y="91" fill="#C6EA3D">你</text>
 </g>
</g>
</g>
<line x1="330" y1="1138" x2="372" y2="1138" stroke="#C6EA3D" stroke-opacity=".6"/><line x1="708" y1="1138" x2="750" y2="1138" stroke="#C6EA3D" stroke-opacity=".6"/>
<text x="540" y="1146" text-anchor="middle" font-family="{SANS}" font-size="19" fill="#fff" opacity=".7" letter-spacing="5">来南伴球，找到附近的球搭子</text>
{wordmark(1250,"#fff",sub=False)}
{grain(.18)}'''
    return page(body)
