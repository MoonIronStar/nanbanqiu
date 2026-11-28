from lib import *  # 品牌常量和绘图工具，用法见 .claude/skills/nanbanqiu-poster/SKILL.md

META = dict(
    id=12, slug='streak', title='打卡', lines=['有人一起，', '打球就成了习惯。'],
    style=['信息图'], tone='深色', demo=True,
    concept='类似 GitHub 的打卡热力图，周末最亮，最新一格是一颗发光的球；下面一张下一场球局小卡片',
    use='讲坚持打球、长期习惯',
)


def svg():
    random.seed(42)
    cols,rows,cs,gap=13,7,52,11; x0,y0=130,486
    cols_svg=''
    cc=["#0F2A20","#2E6B4A","#7FB83A","#C6EA3D"]
    last=None
    for c in range(cols):
        for r in range(rows):
            if c==cols-1 and r>3: lvl=0; fut=True
            else:
                fut=False
                p=random.random()
                wk = r>=5
                if wk: lvl = 3 if p<.45 else (2 if p<.7 else (1 if p<.8 else 0))
                else: lvl = 2 if p<.12 else (1 if p<.25 else 0)
                if c<2: lvl=max(0,lvl-1)
            x=x0+c*(cs+gap); y=y0+r*(cs+gap)
            cols_svg+=f'<rect x="{x}" y="{y}" width="{cs}" height="{cs}" rx="12" fill="{cc[lvl]}" opacity="{.5 if fut else 1}"/>'
            if lvl==3 and c==cols-1 and r==2: last=(x+cs/2,y+cs/2)
    if not last: last=(x0+12*(cs+gap)+cs/2,y0+2*(cs+gap)+cs/2)
    marks=''.join(f'<text x="{x0+c*(cs+gap)}" y="{y0-20}" font-family="{SANS}" font-size="19" fill="#fff" opacity=".55" letter-spacing="3">{t}</text>' for c,t in ((0,"8月"),(4,"9月"),(9,"10月")))
    rowl=''.join(f'<text x="{x0-16}" y="{y0+r*(cs+gap)+34}" text-anchor="end" font-family="{SANS}" font-size="17" fill="#fff" opacity=".4">{t}</text>' for r,t in ((0,"一"),(2,"三"),(4,"五"),(6,"日")))
    leg=''.join(f'<rect x="{772+i*32}" y="948" width="24" height="24" rx="7" fill="{c}"/>' for i,c in enumerate(cc))
    body=f'''
<defs><radialGradient id="bg12" cx="50%" cy="30%" r="90%"><stop offset="0" stop-color="#0E3A2B"/><stop offset="1" stop-color="#040F0A"/></radialGradient></defs>
<rect width="{W}" height="{H}" fill="url(#bg12)"/>
<g fill="#F7EBD6">
 <text x="80" y="238" font-family="{SERIF}" font-weight="700" font-size="84" letter-spacing="3">有人一起，</text>
 <text x="80" y="348" font-family="{SERIF}" font-weight="700" font-size="84" letter-spacing="3" fill="#C6EA3D">打球就成了习惯。</text>
</g>
{marks}{rowl}{cols_svg}
<circle cx="{last[0]}" cy="{last[1]}" r="60" fill="#C6EA3D" opacity=".4" filter="url(#bl14)"/>
{ball('hm',last[0],last[1],34,-22)}
<text x="130" y="966" font-family="{SANS}" font-size="20" fill="#fff" opacity=".55" letter-spacing="3">每个亮点，都是一场球</text>
<text x="746" y="966" text-anchor="end" font-family="{SANS}" font-size="16" fill="#fff" opacity=".4">少</text>{leg}<text x="904" y="966" font-family="{SANS}" font-size="16" fill="#fff" opacity=".4">多</text>
<!-- card -->
<g transform="translate(84 1018)">
 <rect width="912" height="140" rx="30" fill="#fff" opacity=".09"/>
 <rect x=".5" y=".5" width="911" height="139" rx="29.5" fill="none" stroke="#fff" stroke-opacity=".2"/>
 <text x="44" y="70" font-family="{SERIF}" font-weight="700" font-size="46" fill="#F7EBD6" letter-spacing="2">周六</text>
 <text x="46" y="108" font-family="{SANS}" font-size="24" font-weight="500" fill="#C6EA3D" letter-spacing="3">09:00</text>
 <line x1="176" y1="30" x2="176" y2="110" stroke="#fff" stroke-opacity=".2"/>
 <text x="212" y="64" font-family="{SANS}" font-size="32" font-weight="700" fill="#fff" letter-spacing="2">双打 · 缺 1 人</text>
 <text x="212" y="104" font-family="{SANS}" font-size="21" fill="#fff" opacity=".65" letter-spacing="2">水平接近 · 离你 3 km</text>
 <circle cx="548" cy="70" r="11" fill="#F7EBD6" opacity=".85"/><circle cx="580" cy="70" r="11" fill="#F7EBD6" opacity=".85"/><circle cx="612" cy="70" r="11" fill="#F7EBD6" opacity=".85"/>
 <circle cx="644" cy="70" r="10" fill="none" stroke="#C6EA3D" stroke-width="2.5" stroke-dasharray="4 4"/>
 <rect x="700" y="42" width="168" height="56" rx="28" fill="#C6EA3D"/>
 <text x="784" y="79" text-anchor="middle" font-family="{SANS}" font-size="23" font-weight="700" fill="#0B3B2A" letter-spacing="3">申请加入</text>
</g>
<text x="540" y="1214" text-anchor="middle" font-family="{SANS}" font-size="23" fill="#fff" opacity=".75" letter-spacing="6">来南伴球，找到附近的球搭子</text>
{wordmark(1280,"#fff",sub=False)}
{grain(.18)}'''
    return page(body)
