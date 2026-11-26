import os
from lib import *  # 品牌常量和绘图工具，用法见 .claude/skills/nanbanqiu-poster/SKILL.md

META = dict(
    id=15, slug='radar', title='雷达', lines=['附近，总有人', '也想打球。'],
    style=['信息图'], tone='深色', demo=True,
    concept='雷达扫描附近球友，圈上标 1 / 3 / 5 / 10 km',
    use='讲「距离筛选 / 附近球友」',
)


def svg():
    random.seed(33)
    cx,cy,R=540,730,358
    rings=''.join(f'<circle cx="{cx}" cy="{cy}" r="{R*k/4}" fill="none" stroke="#C6EA3D" stroke-opacity="{.5 if k==4 else .25}" stroke-width="2" {"" if k==4 else "stroke-dasharray=\"4 10\""}/>' for k in (1,2,3,4))
    labs=''.join(f'<text x="{cx+10}" y="{cy-R*k/4+26}" font-family="{SANS}" font-size="20" fill="#C6EA3D" opacity=".9" letter-spacing="3">{t}</text>' for k,t in ((1,"1 km"),(2,"3 km"),(3,"5 km"),(4,"10 km")))
    # 亮点：越近越大越亮，越远越小越淡
    dots=''; pts=[]
    for i in range(14):
        near=i<5
        r=random.uniform(.22*R,.55*R) if near else random.uniform(.4*R,.94*R)
        while True:
            a=random.uniform(0,2*math.pi); x=cx+r*math.cos(a); y=cy+r*math.sin(a)
            if all((x-u)**2+(y-v)**2>70**2 for u,v in pts): break
        pts.append((x,y)); t=r/R
        core=(11-5*t) if near else (7.5-3.5*t); op=1-.62*t
        halo=core*3.2
        dots+=f'<g opacity="{op:.2f}"><circle cx="{x:.0f}" cy="{y:.0f}" r="{halo:.0f}" fill="#C6EA3D" opacity=".38" filter="url(#bl6)"/>'
        if near: dots+=f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{core*2.6:.0f}" fill="none" stroke="#C6EA3D" stroke-opacity=".65" stroke-width="2"/>'
        dots+=f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{core:.1f}" fill="#E4F76A"/></g>'
    # 扫描扇形：沿转动方向渐隐拖尾（领先边最亮）
    A0,A1,N=-118,-35,16
    wedge=''
    for k in range(N):
        b0=math.radians(A0+(A1-A0)*k/N); b1=math.radians(A0+(A1-A0)*(k+1)/N+.6)
        op=.62*((k+1)/N)**2.2
        wedge+=f'<path d="M{cx} {cy} L{cx+R*math.cos(b0):.1f} {cy+R*math.sin(b0):.1f} A{R} {R} 0 0 1 {cx+R*math.cos(b1):.1f} {cy+R*math.sin(b1):.1f} Z" fill="url(#sw)" opacity="{op:.3f}"/>'
    a1=math.radians(A1)
    from footer_qr import qr_svg
    qs=104; qx=581; qy=1150; ink='#B5D3BF'; qr_r=qx+qs; txt='扫码加入球局'; fs=17; tw=fs*len(txt)+4*(len(txt)-1); x0=qr_r-tw-27; ty=qy+qs+34
    ribbon=f'<g>{qr_svg(qx,qy,qs,ink=ink,hole=None)}<circle cx="{x0+9:.1f}" cy="{ty-6}" r="7.5" fill="#C6EA3D" stroke="{ink}" stroke-opacity=".55" stroke-width="1.4"/><text x="{x0+27:.1f}" y="{ty}" font-family="{SANS}" font-weight="600" font-size="{fs}" letter-spacing="4" fill="{ink}" opacity=".92">{txt}</text></g>'
    lockup=f'<text x="84" y="86" font-family="{SANS}" font-size="17" font-weight="500" letter-spacing="4" fill="#F7EBD6" opacity=".72">南伴球<tspan dx="14" opacity=".75">www.NanBanQiu.app</tspan></text><line x1="84" y1="106" x2="996" y2="106" stroke="#F7EBD6" stroke-opacity=".26" stroke-width="1"/>'
    body=f'''
<defs>
<radialGradient id="bg15" cx="50%" cy="58%" r="75%"><stop offset="0" stop-color="#14503a"/><stop offset="1" stop-color="#040F0A"/></radialGradient>
<radialGradient id="sw" cx="{cx}" cy="{cy}" r="{R}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#C6EA3D" stop-opacity=".85"/><stop offset="1" stop-color="#C6EA3D" stop-opacity=".08"/></radialGradient>
</defs>
<rect width="{W}" height="{H}" fill="url(#bg15)"/>
<line x1="{cx-R}" y1="{cy}" x2="{cx+R}" y2="{cy}" stroke="#C6EA3D" stroke-opacity=".2"/><line x1="{cx}" y1="{cy-R}" x2="{cx}" y2="{cy+R}" stroke="#C6EA3D" stroke-opacity=".2"/>
{rings}<g filter="url(#bl6)">{wedge}</g>
{labs}{dots}
<line x1="{cx}" y1="{cy}" x2="{cx+R*math.cos(a1):.0f}" y2="{cy+R*math.sin(a1):.0f}" stroke="#E4F76A" stroke-opacity=".8" stroke-width="2.5"/>
<circle cx="{cx}" cy="{cy}" r="70" fill="#C6EA3D" opacity=".35" filter="url(#bl14)"/>
{ball('rd',cx,cy,44,-22)}
<g fill="#F7EBD6">
 {lockup}
 <text x="80" y="226" font-family="{SERIF}" font-weight="700" font-size="76" letter-spacing="3">附近<tspan dx="-2">，</tspan><tspan dx="-34">总有人</tspan></text>
 <text x="80" y="316" font-family="{SERIF}" font-weight="700" font-size="76" letter-spacing="3" fill="#C6EA3D">也想打球。</text>
</g>
{ribbon}
<g transform="translate(-72 0)">{wordmark(1212,"#fff",sub=False)}</g>
{grain(.18)}'''
    return page(body)
