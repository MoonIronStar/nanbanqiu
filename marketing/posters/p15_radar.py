from lib import *  # 品牌常量和绘图工具，用法见 .claude/skills/nanbanqiu-poster/SKILL.md

META = dict(
    id=15, slug='radar', title='雷达', lines=['附近，', '总有人也想打球。'],
    style=['信息图'], tone='深色', demo=True,
    concept='雷达扫描附近球友，圈上标 1 / 3 / 5 / 10 km',
    use='讲「距离筛选 / 附近球友」',
)


def svg():
    random.seed(33)
    cx,cy,R=540,845,360
    rings=''.join(f'<circle cx="{cx}" cy="{cy}" r="{R*k/4}" fill="none" stroke="#C6EA3D" stroke-opacity="{.5 if k==4 else .25}" stroke-width="2" {"" if k==4 else "stroke-dasharray=\"4 10\""}/>' for k in (1,2,3,4))
    labs=''.join(f'<text x="{cx+10}" y="{cy-R*k/4+26}" font-family="{SANS}" font-size="20" fill="#C6EA3D" opacity=".9" letter-spacing="3">{t}</text>' for k,t in ((1,"1 km"),(2,"3 km"),(3,"5 km"),(4,"10 km")))
    dots=''
    for i in range(16):
        a=random.uniform(0,2*math.pi); r=random.uniform(60,R-20)
        x=cx+r*math.cos(a); y=cy+r*math.sin(a); big=i<4
        dots+=f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{26 if big else 14}" fill="#C6EA3D" opacity=".35" filter="url(#bl6)"/>'
        if big: dots+=f'<circle cx="{x:.0f}" cy="{y:.0f}" r="26" fill="none" stroke="#C6EA3D" stroke-opacity=".6" stroke-width="2"/>'
        dots+=f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{9 if big else 6}" fill="#E4F76A"/>'
    a0,a1=math.radians(-95),math.radians(-35)
    wedge=f'M{cx} {cy} L{cx+R*math.cos(a0)} {cy+R*math.sin(a0)} A{R} {R} 0 0 1 {cx+R*math.cos(a1)} {cy+R*math.sin(a1)} Z'
    callouts=''
    for (x,y,t,dx,dy) in ((599,709,'2.1 km · 想打双打',70,-62),(351,573,'6.8 km · 周六 9:00',-231,-56),(314,733,'4.4 km · 1 人',-40,64)):
        w=len(t)*17+30; lx=x+dx; ly=y+dy
        lx=max(60,min(lx,1020-w))
        callouts+=f'<line x1="{x}" y1="{y}" x2="{lx+w/2:.0f}" y2="{ly+(34 if dy<0 else 0)}" stroke="#C6EA3D" stroke-opacity=".5"/><rect x="{lx}" y="{ly}" width="{w}" height="34" rx="17" fill="#0B3B2A" stroke="#C6EA3D" stroke-opacity=".7"/><text x="{lx+w/2:.0f}" y="{ly+23}" text-anchor="middle" font-family="{SANS}" font-size="17" fill="#F7EBD6">{t}</text>'
    ribbon=f'<g><path d="M{W-270} 0 L{W} 270 L{W} 150 L{W-150} 0 Z" fill="#C6EA3D"/><path d="M{W-270} 0 L{W-150} 0 L{W-210} 0 Z" fill="none"/><text transform="translate({W-108},{108}) rotate(45)" text-anchor="middle" font-family="{SERIF}" font-weight="900" font-size="40" letter-spacing="8" fill="#0B3B2A">邀球</text></g>'
    body=f'''
<defs>
<radialGradient id="bg15" cx="50%" cy="62%" r="75%"><stop offset="0" stop-color="#14503a"/><stop offset="1" stop-color="#040F0A"/></radialGradient>
<radialGradient id="sw" cx="50%" cy="100%" r="100%" gradientUnits="objectBoundingBox"><stop offset="0" stop-color="#C6EA3D" stop-opacity=".55"/><stop offset="1" stop-color="#C6EA3D" stop-opacity="0"/></radialGradient>
</defs>
<rect width="{W}" height="{H}" fill="url(#bg15)"/>
<line x1="{cx-R}" y1="{cy}" x2="{cx+R}" y2="{cy}" stroke="#C6EA3D" stroke-opacity=".2"/><line x1="{cx}" y1="{cy-R}" x2="{cx}" y2="{cy+R}" stroke="#C6EA3D" stroke-opacity=".2"/>
{rings}<path d="{wedge}" fill="url(#sw)" filter="url(#bl6)"/>
{labs}{dots}
<line x1="{cx}" y1="{cy}" x2="{cx+R*math.cos(a1):.0f}" y2="{cy+R*math.sin(a1):.0f}" stroke="#E4F76A" stroke-opacity=".75" stroke-width="2.5"/>
{callouts}
<circle cx="{cx}" cy="{cy}" r="70" fill="#C6EA3D" opacity=".35" filter="url(#bl14)"/>
{ball('rd',cx,cy,44,-22)}
<g fill="#F7EBD6">
 <text x="84" y="130" font-family="{SANS}" font-size="17" font-weight="500" letter-spacing="9" opacity=".7">NEARBY · 附近</text>
 <line x1="84" y1="152" x2="150" y2="152" stroke="#C6EA3D" stroke-width="3"/>
 <text x="80" y="290" font-family="{SERIF}" font-weight="700" font-size="100" letter-spacing="4">附近，</text>
 <text x="80" y="404" font-family="{SERIF}" font-weight="700" font-size="100" letter-spacing="4" fill="#C6EA3D">总有人也想打球。</text>
</g>
{ribbon}
<text x="84" y="1296" font-family="{SANS}" font-size="16" fill="#F7EBD6" opacity=".5" letter-spacing="2">示意 · 位置与人数仅作排版示例</text>
{wordmark(1272,"#fff",sub=False)}
{grain(.18)}'''
    return page(body)
