from lib import *
import footer
META = dict(id=273, slug='ao-together-summer', title='一起看澳网 · 夏日并肩', lines=['一起看澳网'], style=['澳网季','极简'], tone='浅色', demo=False,
    concept='清凉浅蓝的远景球场，前景两个背影肩靠肩一起看；一句话讲清「日程选手都替你记着」', use='一起看澳网 入口海报 E（陪伴 + 信任）')
def lerp(a, b, t): return a + (b - a) * t
def svg():
    NAVY, LIME = '#14307F', '#D8F73F'
    hy, by = 560, 880                      # 球场远端 / 近端 y
    fx0, fx1, nx0, nx1 = 400, 680, 70, 1010   # 远端 / 近端 左右 x
    def X(t, side): return lerp(fx0 if side == 0 else fx1, nx0 if side == 0 else nx1, t)
    def Y(t): return lerp(hy, by, t)
    def L(t0, t1, u0, u1):                  # 在球场内按 (纵向t, 横向u) 连线
        def P(t, u): return (lerp(X(t,0), X(t,1), u), Y(t))
        a, b = P(t0, u0), P(t1, u1); return f'<line x1="{a[0]:.1f}" y1="{a[1]:.1f}" x2="{b[0]:.1f}" y2="{b[1]:.1f}"/>'
    sg, sd = .125, .875                     # 单打线占比
    lines = L(0,0,0,1)+L(1,1,0,1)+L(0,1,0,0)+L(0,1,1,1)+L(0,1,sg,sg)+L(0,1,sd,sd)+L(.22,.22,sg,sd)+L(.78,.78,sg,sd)+L(.22,.78,.5,.5)
    net_t = .5; nl = (lerp(X(net_t,0),X(net_t,1),0)-18, Y(net_t)); nr = (lerp(X(net_t,0),X(net_t,1),1)+18, Y(net_t))
    court = f'''<polygon points="{fx0},{hy} {fx1},{hy} {nx1},{by} {nx0},{by}" fill="#8FD0EC"/>
<polygon points="{fx0},{hy} {fx1},{hy} {nx1},{by} {nx0},{by}" fill="#7CC6E8"/>
<g stroke="#fff" stroke-width="3" opacity=".9">{lines}</g>
<rect x="{nl[0]:.0f}" y="{nl[1]-26:.0f}" width="{nr[0]-nl[0]:.0f}" height="26" fill="#fff" opacity=".35"/>
<line x1="{nl[0]:.0f}" y1="{nl[1]-26:.0f}" x2="{nr[0]:.0f}" y2="{nr[1]-26:.0f}" stroke="#fff" stroke-width="4"/>'''
    # 两个背影：肩靠肩，左边的头微微向右靠
    def person(cx, cy, tilt, col, hx=0):
        sh = f'M{cx-125} 1160 C{cx-125} {cy+118} {cx-72} {cy+84} {cx} {cy+80} C{cx+72} {cy+84} {cx+125} {cy+118} {cx+125} 1160 Z'
        return f'''<path d="{sh}" fill="{col}"/><rect x="{cx-27+hx/2}" y="{cy+34}" width="54" height="56" rx="22" fill="{col}"/>
<g transform="rotate({tilt} {cx+hx} {cy+30})"><ellipse cx="{cx+hx}" cy="{cy}" rx="52" ry="58" fill="{col}"/></g>'''
    ppl = person(452, 985, 10, '#173A9C', 22) + person(622, 1000, -3, '#0F2670')

    def card(x, icon, big, small):
        return f'''<g transform="translate({x} 290)"><rect width="296" height="132" rx="26" fill="#fff" opacity=".78"/><rect width="296" height="132" rx="26" fill="none" stroke="#fff" stroke-width="2"/>
<g transform="translate(30 42)">{icon}</g>
<text x="98" y="70" font-family="{SERIF}" font-weight="900" font-size="38" fill="{NAVY}">{big}</text>
<text x="98" y="106" font-family="{SANS}" font-size="21" letter-spacing="2" fill="{NAVY}" opacity=".7">{small}</text></g>'''
    ic_cal = f'<rect x="0" y="4" width="46" height="40" rx="8" fill="none" stroke="{NAVY}" stroke-width="4"/><rect x="0" y="4" width="46" height="13" rx="6" fill="{NAVY}"/><circle cx="14" cy="30" r="4" fill="{NAVY}"/><circle cx="32" cy="30" r="4" fill="{LIME}" stroke="{NAVY}" stroke-width="2"/>'
    ic_pin = f'<path d="M23 48 C8 30 4 24 4 17 A19 19 0 0 1 42 17 C42 24 38 30 23 48Z" fill="{NAVY}"/><circle cx="23" cy="17" r="8" fill="{LIME}"/>'
    ic_ppl = f'<circle cx="23" cy="14" r="11" fill="{NAVY}"/><path d="M2 46 C2 30 12 26 23 26 C34 26 44 30 44 46Z" fill="{NAVY}"/><circle cx="40" cy="8" r="7" fill="{LIME}" stroke="{NAVY}" stroke-width="2"/>'
    cards = card(70, ic_cal, "几号", "01.10–01.31") + card(392, ic_pin, "哪个场", "RLA·MCA·JCA") + card(714, ic_ppl, "谁登场", "选手 · 场次")
    body = f'''<defs>
<linearGradient id="skyE" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F3FBFE"/><stop offset=".55" stop-color="#CBEBF7"/><stop offset="1" stop-color="#9ED8EE"/></linearGradient>
<linearGradient id="botE" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#14307F"/><stop offset="1" stop-color="#0A1B52"/></linearGradient>
</defs>
<rect width="{W}" height="{H}" fill="url(#skyE)"/>
<circle cx="840" cy="520" r="150" fill="#fff" opacity=".75" filter="url(#bl14)"/>
<circle cx="840" cy="520" r="86" fill="#fff" opacity=".9"/>
<path d="M780 460 Q820 520 780 580" fill="none" stroke="{NAVY}" stroke-opacity=".12" stroke-width="4"/><path d="M900 460 Q860 520 900 580" fill="none" stroke="{NAVY}" stroke-opacity=".12" stroke-width="4"/>
{court}
{cards}
<ellipse cx="540" cy="{Y(.7):.0f}" rx="22" ry="6" fill="{NAVY}" opacity=".18"/>{ball('e1', 540, Y(.7)-14, 15, 0)}
<text x="84" y="168" font-family="{SERIF}" font-weight="900" font-size="60" letter-spacing="4" fill="{NAVY}">一起看澳网</text>
<text x="86" y="222" font-family="{SANS}" font-size="28" letter-spacing="5" fill="{NAVY}" opacity=".85">日程与选手，都替你记着。</text>
<rect x="0" y="1150" width="{W}" height="200" fill="url(#botE)"/>
{ppl}
<rect x="0" y="1150" width="{W}" height="200" fill="url(#botE)"/>
<text x="540" y="1206" text-anchor="middle" font-family="{SANS}" font-size="26" letter-spacing="8" fill="#fff" opacity=".9">我们陪你一起看</text>
{footer.mark(1262, "#fff", ring='#14307F')}{grain(.1)}'''
    return page(body)
