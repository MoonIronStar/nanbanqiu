from lib import *  # 品牌常量和绘图工具，用法见 .claude/skills/nanbanqiu-poster/SKILL.md

META = dict(
    id=3, slug='week-timeline', title='这周打几场', lines=['这周，', '打几场？'],
    style=['信息图'], tone='深色', demo=True,
    concept='把未来 7 天的球局画成时间轴，周六亮起一颗球，下面一张球局小卡片',
    use='讲「7 天球局」功能',
)


def svg():
    import base64, os
    ico=base64.b64encode(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','icons','icon.svg'),'rb').read()).decode()
    gw=718; x0=(W-gw)//2; base=830; cw=56
    days=["今天","周五","周六","周日","周一","周二","周三"]
    hs=[.34,.52,1.0,.78,.26,.42,.6]
    step=(gw-cw)/6
    caps=''; labs=''; ball_at=None
    for i,(d,h) in enumerate(zip(days,hs)):
        cx=x0+cw/2+i*step; ch=int(max(70,300*h)); top=base-ch; hi=(i==2)
        caps+=f'<rect x="{cx-cw/2:.1f}" y="{top}" width="{cw}" height="{ch}" rx="{cw/2}" fill="{"#C6EA3D" if hi else "#2E6B4A"}" opacity="{1 if hi else .55+.3*h:.2f}"/>'
        labs+=f'<text x="{cx:.1f}" y="{base+44}" text-anchor="middle" font-family="{SANS}" font-size="19" font-weight="{700 if hi else 400}" fill="#F7EBD6" opacity="{1 if hi else .55}" letter-spacing="2">{d}</text>'
        if hi: ball_at=(cx,top-52)
    cardy=base+88
    body=f'''
<defs>
<radialGradient id="bg3" cx="50%" cy="38%" r="90%"><stop offset="0" stop-color="#0E3A2B"/><stop offset="1" stop-color="#05140E"/></radialGradient>
<linearGradient id="cd3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1B4B38"/><stop offset="1" stop-color="#123B2B"/></linearGradient>
<clipPath id="ic3"><rect x="26" y="22" width="36" height="36" rx="9"/></clipPath>
</defs>
<rect width="{W}" height="{H}" fill="url(#bg3)"/>
<g font-family="{SERIF}" font-weight="700" font-size="54" letter-spacing="3" text-anchor="middle">
 <text x="541" y="214" fill="#F7EBD6">这周，</text>
 <text x="541" y="288" fill="#C6EA3D">打几场？</text>
</g>
<line x1="{x0}" y1="{base+10}" x2="{x0+gw}" y2="{base+10}" stroke="#fff" stroke-opacity=".12"/>
{caps}{labs}
<circle cx="{ball_at[0]:.1f}" cy="{ball_at[1]}" r="46" fill="#C6EA3D" opacity=".4" filter="url(#bl14)"/>
{ball('wk',ball_at[0],ball_at[1],30,-22)}
<g transform="translate({x0} {cardy})">
 <ellipse cx="{gw/2}" cy="152" rx="{gw/2-20}" ry="16" fill="#000" opacity=".4" filter="url(#bl14)"/>
 <rect width="{gw}" height="132" rx="32" fill="url(#cd3)"/>
 <rect x=".5" y=".5" width="{gw-1}" height="131" rx="31.5" fill="none" stroke="#fff" stroke-opacity=".2"/>
 <image href="data:image/svg+xml;base64,{ico}" x="26" y="22" width="36" height="36" clip-path="url(#ic3)"/>
 <text x="76" y="46" font-family="{SANS}" font-size="16" font-weight="500" fill="#F7EBD6" opacity=".75" letter-spacing="3">南伴球</text>
 <text x="{gw-26}" y="46" text-anchor="end" font-family="{SANS}" font-size="15" fill="#fff" opacity=".45" letter-spacing="2">现在</text>
 <text x="28" y="92" font-family="{SANS}" font-size="29" font-weight="700" fill="#fff" letter-spacing="1.5">周六 09:00 · 双打 · 缺 1 人</text>
 <text x="28" y="119" font-family="{SANS}" font-size="17" fill="#fff" opacity=".62" letter-spacing="1.5">水平接近 · 离你 3 km · 点一下就能申请</text>
</g>
{wordmark(1216,"#fff",sub=False)}
<text x="543" y="1296" text-anchor="middle" font-family="{SANS}" font-size="20" fill="#F7EBD6" opacity=".78" letter-spacing="6">未来 7 天的球局，都在这里</text>
{grain(.18)}'''
    return page(body)
