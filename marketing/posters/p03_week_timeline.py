from lib import *  # 品牌常量和绘图工具，用法见 .claude/skills/nanbanqiu-poster/SKILL.md

META = dict(
    id=3, slug='week-timeline', title='这周打几场', lines=['这周，', '打几场？'],
    style=['信息图'], tone='深色', demo=True,
    concept='用户自己的一周：打过的日子叠着小网球（周二 1 场、周四 2 场），周六刚报名的那颗发光，周日是空位；右上一条报名成功的通知',
    use='讲「记录我的每一周、约上就有一格亮」',
)


def svg():
    import base64, os
    ico=base64.b64encode(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','icons','icon.svg'),'rb').read()).decode()
    days=["周一","周二","周三","周四","周五","周六","周日"]
    en=["MON","TUE","WED","THU","FRI","SAT","SUN"]
    plays=[0,1,0,2,0,1,0]          # 每天打（或约到）的场数；周六 = 刚报名成功
    base=892; R=58; pitch=132; x0=140
    items=''; labs=''
    for i,d in enumerate(days):
        cx=x0+i*pitch; hi=(i==5)
        for k in range(plays[i]):
            cy=base-R-10-k*(2*R+14)
            if hi:
                items+=f'<circle cx="{cx}" cy="{cy}" r="120" fill="#C6EA3D" opacity=".28" filter="url(#bl28)"/>'+ball('w%d_%d'%(i,k),cx,cy,R+6,-22)
            else:
                items+=f'<g opacity=".58">{ball("w%d_%d"%(i,k),cx,cy,R,-22+k*40)}</g>'
        if i==6:
            items+=f'<circle cx="{cx}" cy="{base-R-10}" r="{R-2}" fill="none" stroke="#C6EA3D" stroke-opacity=".55" stroke-width="2.5" stroke-dasharray="3 9" stroke-linecap="round"/>'
        elif plays[i]==0:
            items+=f'<circle cx="{cx}" cy="{base-14}" r="4" fill="#F7EBD6" opacity=".25"/>'
        labs+=f'<text x="{cx}" y="{base+46}" text-anchor="middle" font-family="{SANS}" font-size="24" font-weight="{700 if hi else 400}" fill="#F7EBD6" opacity="{1 if hi else .55}" letter-spacing="2">{d}</text>'
        labs+=f'<text x="{cx}" y="{base+78}" text-anchor="middle" font-family="{SANS}" font-size="13" fill="#fff" opacity=".3" letter-spacing="4">{en[i]}</text>'
    body=f'''
<defs>
<radialGradient id="bg3" cx="50%" cy="38%" r="90%"><stop offset="0" stop-color="#0E3A2B"/><stop offset="1" stop-color="#05140E"/></radialGradient>
<linearGradient id="cd3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1B4B38"/><stop offset="1" stop-color="#123B2B"/></linearGradient>
<clipPath id="ic3"><rect x="24" y="18" width="30" height="30" rx="8"/></clipPath>
<radialGradient id="lamp" cx="50%" cy="0%" r="70%"><stop offset="0" stop-color="#FFD9A0" stop-opacity=".3"/><stop offset="1" stop-color="#FFD9A0" stop-opacity="0"/></radialGradient>
</defs>
<rect width="{W}" height="{H}" fill="url(#bg3)"/>
<rect width="{W}" height="900" fill="url(#lamp)"/>
<g filter="url(#bl28)"><circle cx="860" cy="60" r="80" fill="#FFD9A0" opacity=".28"/></g>
<g fill="#F7EBD6" font-family="{SERIF}" font-weight="700" font-size="84" letter-spacing="3">
 <text x="80" y="208">这周，</text>
 <text x="80" y="304">打几场？</text>
</g>
<line x1="{x0-60}" y1="{base}" x2="{x0+6*pitch+60}" y2="{base}" stroke="#fff" stroke-opacity=".16"/>
{items}{labs}
<g transform="translate(560 372)" opacity=".7">
 <rect width="428" height="92" rx="26" fill="url(#cd3)"/>
 <rect x=".5" y=".5" width="427" height="91" rx="25.5" fill="none" stroke="#fff" stroke-opacity=".16"/>
 <image href="data:image/svg+xml;base64,{ico}" x="24" y="18" width="30" height="30" clip-path="url(#ic3)"/>
 <text x="66" y="39" font-family="{SANS}" font-size="15" font-weight="500" fill="#F7EBD6" opacity=".8" letter-spacing="3">南伴球</text>
 <text x="402" y="39" text-anchor="end" font-family="{SANS}" font-size="14" fill="#fff" opacity=".5" letter-spacing="2">现在</text>
 <text x="26" y="73" font-family="{SANS}" font-size="23" font-weight="700" fill="#fff" letter-spacing="1">周六 09:00 单打，报名成功。</text>
</g>
{wordmark(1196,"#fff",sub=False)}
<text x="543" y="1274" text-anchor="middle" font-family="{SANS}" font-size="20" fill="#F7EBD6" opacity=".78" letter-spacing="6">来南伴球，找到附近的球搭子</text>
{grain(.18)}'''
    return page(body)
