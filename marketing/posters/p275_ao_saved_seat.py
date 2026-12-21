from lib import *
import footer
META = dict(id=275, slug='ao-saved-seat', title='一起看澳网 · 给你留了个位子', lines=['一起看澳网'], style=['澳网季','极简'], tone='深色', demo=False,
    concept='271 精修：看台上一点橙红的「我」旁边，留了一个空心虚线圈，给看海报的你', use='一起看澳网 入口海报 C2（共鸣 + 参与）')
def svg():
    random.seed(275); LIME='#D8F73F'; cx, cy = 540, 690
    dots = ''
    for k in range(6):
        rx, ry = 190+34*k, 290+34*k
        per = math.pi*(3*(rx+ry)-math.sqrt((3*rx+ry)*(rx+3*ry)))
        n = int(per/27)
        for j in range(n):
            a = 2*math.pi*j/n; x = cx+rx*math.cos(a); y = cy+ry*math.sin(a)
            c, o, r = '#fff', .22+.1*random.random(), 6.5
            if random.random() < .07: c, o = LIME, .9
            dots += f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r}" fill="{c}" opacity="{o:.2f}"/>'
    ang = -0.75; R3 = (170+34*3, 270+34*3)
    def pt(da): return (cx+R3[0]*math.cos(ang+da), cy+R3[1]*math.sin(ang+da))
    me, seat = pt(0), pt(0.075)
    # 把这两个位置附近的普通点盖掉
    dots += f'<circle cx="{me[0]:.0f}" cy="{me[1]:.0f}" r="22" fill="#0A1E6B"/><circle cx="{seat[0]:.0f}" cy="{seat[1]:.0f}" r="22" fill="#0A1E6B"/>'
    you = me
    court = f'''<rect x="{cx-125}" y="{cy-205}" width="250" height="410" rx="4" fill="#1B50C8"/>
<g fill="none" stroke="#fff" stroke-width="2.5" opacity=".9"><rect x="{cx-125}" y="{cy-205}" width="250" height="410"/><line x1="{cx-94}" y1="{cy-205}" x2="{cx-94}" y2="{cy+205}"/><line x1="{cx+94}" y1="{cy-205}" x2="{cx+94}" y2="{cy+205}"/>
<line x1="{cx-94}" y1="{cy-100}" x2="{cx+94}" y2="{cy-100}"/><line x1="{cx-94}" y1="{cy+100}" x2="{cx+94}" y2="{cy+100}"/><line x1="{cx}" y1="{cy-100}" x2="{cx}" y2="{cy+100}"/>
<line x1="{cx-145}" y1="{cy}" x2="{cx+145}" y2="{cy}" stroke-width="4"/></g>'''
    body = f'''<defs><radialGradient id="bgC" cx="50%" cy="58%" r="70%"><stop offset="0" stop-color="#14349A"/><stop offset="1" stop-color="#050F36"/></radialGradient></defs>
<rect width="{W}" height="{H}" fill="url(#bgC)"/>{dots}{court}
<circle cx="{me[0]:.0f}" cy="{me[1]:.0f}" r="30" fill="#FF5A36" opacity=".35" filter="url(#bl6)"/><circle cx="{me[0]:.0f}" cy="{me[1]:.0f}" r="11" fill="#FF5A36"/><circle cx="{seat[0]:.0f}" cy="{seat[1]:.0f}" r="17" fill="none" stroke="#FF5A36" stroke-width="3" stroke-dasharray="2 7" stroke-linecap="round"/><path d="M{seat[0]+20:.0f} {seat[1]-14:.0f} Q{seat[0]+30:.0f} {seat[1]-70:.0f} {seat[0]+60:.0f} {seat[1]-100:.0f}" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2" stroke-dasharray="2 8" stroke-linecap="round"/><text x="{seat[0]+75:.0f}" y="{seat[1]-92:.0f}" text-anchor="start" font-family="{SERIF}" font-weight="700" font-size="30" fill="#fff">这里，留给你</text>
{ball('c1', cx, cy-60, 20, 0)}
<text x="84" y="150" font-family="{SERIF}" font-weight="900" font-size="68" letter-spacing="4" fill="#fff">一起看澳网</text>
<text x="86" y="206" font-family="{SANS}" font-size="25" letter-spacing="6" fill="{LIME}">非官方日程 · 看球社区</text>
<text x="540" y="1222" text-anchor="middle" font-family="{SANS}" font-size="24" letter-spacing="8" fill="#fff" opacity=".7">日程 · 选手 · 一起看</text>{footer.mark(1274, "#fff")}{grain(.12)}'''
    return page(body)
