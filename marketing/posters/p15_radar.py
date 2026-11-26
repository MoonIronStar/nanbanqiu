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
    cx,cy,R=540,764,340
    rings=''.join(f'<circle cx="{cx}" cy="{cy}" r="{R*k/4}" fill="none" stroke="#C6EA3D" stroke-opacity="{.75 if k==4 else .3}" stroke-width="2" {"" if k==4 else "stroke-dasharray=\"4 10\""}/>' for k in (1,2,3,4))
    labs=''.join(f'<text x="{cx+10}" y="{cy-R*k/4+26}" font-family="{SANS}" font-size="22" fill="#D6F264" opacity="1" letter-spacing="3">{t}</text>' for k,t in ((1,"1 km"),(2,"3 km"),(3,"5 km"),(4,"10 km")))
    # 亮点：越近越大越亮，越远越小越淡
    dots=''; pts=[]
    for i in range(12):
        near=i<4
        r=random.uniform(.22*R,.55*R) if near else random.uniform(.4*R,.94*R)
        while True:
            a=random.uniform(0,2*math.pi) if i<10 else random.uniform(math.radians(15),math.radians(75))
            x=cx+r*math.cos(a); y=cy+r*math.sin(a)
            if all((x-u)**2+(y-v)**2>70**2 for u,v in pts): break
        pts.append((x,y)); t=r/R
        core=(14-6*t) if near else (9-4*t); op=1-.42*t
        ang=math.degrees(math.atan2(y-cy,x-cx)); lit=(-75<=ang<=-30) and t<.95
        halo=core*(4.6 if lit else 3.4)
        dots+=f'<g opacity="{op:.2f}"><circle cx="{x:.0f}" cy="{y:.0f}" r="{halo:.0f}" fill="#C6EA3D" opacity="{.62 if lit else .45}" filter="url(#bl6)"/>'
        if near or lit: dots+=f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{core*2.4:.0f}" fill="none" stroke="#E4F76A" stroke-opacity="{.9 if lit else .6}" stroke-width="2"/>'
        dots+=f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{core:.1f}" fill="#E4F76A"/></g>'
    # 扫描扇形：沿转动方向渐隐拖尾（领先边最亮）
    A0,A1,N=-116,-35,48; Rr=R*1.34
    wedge=''
    for k in range(N):
        b0=math.radians(A0+(A1-A0)*k/N); b1=math.radians(A0+(A1-A0)*(k+1)/N+.6)
        op=.5*((k+1)/N)**2.4
        wedge+=f'<path d="M{cx} {cy} L{cx+Rr*math.cos(b0):.1f} {cy+Rr*math.sin(b0):.1f} A{Rr} {Rr} 0 0 1 {cx+Rr*math.cos(b1):.1f} {cy+Rr*math.sin(b1):.1f} Z" fill="url(#sw)" opacity="{op:.3f}"/>'
    a1=math.radians(A1)
    ex,ey=cx+Rr*math.cos(a1),cy+Rr*math.sin(a1)
    # 光波：沿扫描方向向外扩散的几段弧，越远越淡越宽
    waves=''
    for rk,sp,op in ((.50,9,.7),(.78,11,.55),(1.06,13,.4),(1.30,15,.22)):
        ra=a1-math.radians(7)
        t0,t1=ra-math.radians(sp),ra+math.radians(sp)
        waves+=f'<path d="M{cx+R*rk*math.cos(t0):.1f} {cy+R*rk*math.sin(t0):.1f} A{R*rk:.1f} {R*rk:.1f} 0 0 1 {cx+R*rk*math.cos(t1):.1f} {cy+R*rk*math.sin(t1):.1f}" fill="none" stroke="#E4F76A" stroke-opacity="{op}" stroke-width="1.6" stroke-linecap="round"/>'
    from footer_qr import qr_svg
    qs=116; qx=578; qy=1160; ink='#B5D3BF'; ty=qy+qs+30
    ribbon=f'<g>{qr_svg(qx,qy,qs,ink=ink,hole=None)}<circle cx="{qx+6}" cy="{ty-5.5}" r="6" fill="#C6EA3D" stroke="{ink}" stroke-opacity=".55" stroke-width="1.2"/><text x="{qx+19}" y="{ty}" textLength="{qs-19}" lengthAdjust="spacing" font-family="{SANS}" font-weight="600" font-size="15.5" fill="{ink}" opacity=".92">扫码加入球局</text></g>'
    lockup=f'<text x="84" y="84" font-family="{SANS}" font-size="17" font-weight="500" letter-spacing="4" fill="#F7EBD6" opacity=".72">南伴球<tspan dx="14" opacity=".75">www.NanBanQiu.app</tspan></text><line x1="84" y1="102" x2="402" y2="102" stroke="#F7EBD6" stroke-opacity=".26" stroke-width="1"/>'
    body=f'''
<defs>
<radialGradient id="bg15" cx="50%" cy="58%" r="75%"><stop offset="0" stop-color="#14503a"/><stop offset="1" stop-color="#040F0A"/></radialGradient>
<radialGradient id="sw" cx="{cx}" cy="{cy}" r="{Rr}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#C6EA3D" stop-opacity=".9"/><stop offset=".74" stop-color="#C6EA3D" stop-opacity=".34"/><stop offset="1" stop-color="#C6EA3D" stop-opacity="0"/></radialGradient><linearGradient id="beam" gradientUnits="userSpaceOnUse" x1="{cx}" y1="{cy}" x2="{ex:.0f}" y2="{ey:.0f}"><stop offset="0" stop-color="#F2FF9A" stop-opacity=".95"/><stop offset=".72" stop-color="#E4F76A" stop-opacity=".7"/><stop offset="1" stop-color="#E4F76A" stop-opacity="0"/></linearGradient>
<radialGradient id="vg15" cx="50%" cy="48%" r="75%"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".42"/></radialGradient><radialGradient id="hl15"><stop offset="0" stop-color="#2E8A62" stop-opacity=".30"/><stop offset="1" stop-color="#2E8A62" stop-opacity="0"/></radialGradient>
</defs>
<rect width="{W}" height="{H}" fill="url(#bg15)"/>
<rect width="{W}" height="{H}" fill="url(#vg15)"/>
<circle cx="{cx}" cy="{cy}" r="{R*1.1:.0f}" fill="url(#hl15)"/>
<line x1="{cx-R}" y1="{cy}" x2="{cx+R}" y2="{cy}" stroke="#C6EA3D" stroke-opacity=".28"/><line x1="{cx}" y1="{cy-R}" x2="{cx}" y2="{cy+R}" stroke="#C6EA3D" stroke-opacity=".28"/>
{rings}<g filter="url(#bl14)" opacity=".6">{wedge}</g><g filter="url(#bl6)">{wedge}</g>
{labs}{dots}
<line x1="{cx}" y1="{cy}" x2="{ex:.0f}" y2="{ey:.0f}" stroke="url(#beam)" stroke-width="10" opacity=".22" filter="url(#bl6)"/><line x1="{cx}" y1="{cy}" x2="{ex:.0f}" y2="{ey:.0f}" stroke="url(#beam)" stroke-width="2.4" stroke-linecap="round"/>

<circle cx="{cx}" cy="{cy}" r="70" fill="#C6EA3D" opacity=".35" filter="url(#bl14)"/>
{ball('rd',cx,cy,44,-22)}
<g fill="#F7EBD6">
 {lockup}
 <text x="80" y="222" font-family="{SERIF}" font-weight="700" font-size="76" letter-spacing="3">附近<tspan>，</tspan><tspan dx="-20">总有人</tspan></text>
 <text x="80" y="310" font-family="{SERIF}" font-weight="700" font-size="76" letter-spacing="3" fill="#C6EA3D">也想打球。</text>
 <text x="84" y="364" font-family="{SANS}" font-size="27" font-weight="500" letter-spacing="6" fill="#F7EBD6" opacity=".82">在南伴球<tspan dx="-9">，</tspan><tspan dx="-12">找到附近的网球小伙伴</tspan></text>
</g>
{ribbon}
<g transform="translate(-80 0)">{wordmark(1226,"#fff",sub=False)}</g>
{grain(.18)}'''
    return page(body)
