from lib import *
import footer

META = dict(
    id=260, slug='cross-rackets', title='交叉的拍', lines=['一个人练，', '不如两个人打。'],
    style=['排版', '线稿', '杂志'], tone='深色', demo=False,
    concept='深绿纸张上，两支经典造型的拍子在拍喉处交叉成X，线稿式勾边，一奶油一荧光黄绿；两个拍头之间悬着一颗球。杂志封面的版式和粗衬线大字。',
    use='朋友圈、小红书；上线引导 · 找球搭子',
)

# 球拍线稿：按用户给的参考图量出来的比例（原图 375×980）：
# 高椭圆拍头 + 双线拍框 + 直角网格拍线 + 水滴形拍喉 + 直柄带底帽；柄底中心 (187, 978)
OX, OY = 187, 978
LW = 9.5


def smooth(pts):
    """Catmull-Rom → 三次贝塞尔，让折线点连成平滑曲线"""
    d = f'M{pts[0][0]} {pts[0][1]}'
    for i in range(len(pts) - 1):
        p0, p1, p2, p3 = pts[max(i - 1, 0)], pts[i], pts[i + 1], pts[min(i + 2, len(pts) - 1)]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d += f' C{c1[0]:.1f} {c1[1]:.1f} {c2[0]:.1f} {c2[1]:.1f} {p2[0]} {p2[1]}'
    return d


OUT_L = [(79, 450), (93.5, 480), (109, 510), (123.5, 540), (136, 570), (147, 600), (154, 630), (159, 660), (161, 690)]
IN_L = [(118, 482), (128, 510), (142, 540), (154.5, 570), (164.5, 600), (171.5, 630), (177, 652)]
mir = lambda pts: [(374 - x, y) for x, y in pts]


def racket_shape(x, y, ang, s, col, sid, strings=True, lw=None, solid_handle=False):
    """参考图的球拍。(x,y)=柄底，ang=偏离竖直角，s=缩放。"""
    grid = ''.join(f'<path d="M{60.5 + 25.4 * i:.1f} 0 V500"/>' for i in range(11)) + ''.join(f'<path d="M0 {9 + 25.4 * k:.1f} H374"/>' for k in range(20))
    return (f'<g transform="translate({x} {y}) rotate({ang}) scale({s}) translate({-OX} {-OY})" fill="none" stroke="{col}" stroke-width="{lw or LW}" stroke-linecap="round" stroke-linejoin="round">'
            f'<clipPath id="k{sid}"><ellipse cx="187" cy="250" rx="170" ry="231"/></clipPath>'
            + (f'<g clip-path="url(#k{sid})" stroke-width="3.6" opacity=".85">{grid}</g>' if strings else '') +
            '<ellipse cx="187" cy="250" rx="183.5" ry="247"/><ellipse cx="187" cy="250" rx="172" ry="233"/>'
            f'<path d="{smooth(OUT_L)}"/><path d="{smooth(mir(OUT_L))}"/><path d="{smooth(IN_L)}"/><path d="{smooth(mir(IN_L))}"/>'
            '<path d="M177 652 H197"/><path d="M161 667 H211"/>'
            '<path d="M161 667 V948 M211 667 V948"/><rect x="158" y="948" width="55" height="28" rx="3"' + (' fill="' + col + '"' if solid_handle else '') + '/>'
            + (f'<rect x="161" y="667" width="50" height="284" fill="{col}" stroke="none"/>' if solid_handle else '') + '</g>')


def silhouette(x, y, ang, s):
    """实心轮廓（用来给压在下面的那支拍打掉重叠线）"""
    body = (f'<ellipse cx="187" cy="250" rx="188" ry="251"/><path d="{smooth(OUT_L)} L161 948 L213 948 L213 976 L158 976 L161 948 L211 948 {smooth(mir(OUT_L)[::-1])[:0]} Z"/>'
            f'<path d="M{OUT_L[0][0]} {OUT_L[0][1]} ' + ' '.join(f'L{px} {py}' for px, py in OUT_L[1:]) + ' L161 976 L213 976 ' + ' '.join(f'L{px} {py}' for px, py in mir(OUT_L)[::-1]) + ' Z"/>')
    return f'<g transform="translate({x} {y}) rotate({ang}) scale({s}) translate({-OX} {-OY})" fill="#000" stroke="#000" stroke-width="14" stroke-linejoin="round">{body}</g>'


def svg():
    random.seed(260)
    cream, lime = C['cream'], C['lime']
    B, D, A, sc = 1200, 279, 48, 0.9
    pa, pb = (540 + D, B, -A, sc), (540 - D, B, A, sc)
    r1 = racket_shape(*pa, cream, 'a')          # 先画，被第二支压住
    r2 = racket_shape(*pb, lime, 'b')
    sil2 = racket_shape(*pb, '#000', 'm', strings=False, lw=LW + 10, solid_handle=True)   # 只挡住压在上面的线条和实心手柄，镂空处仍能看到下面那支
    body = f'''
<defs>
<linearGradient id="in260" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2F8F69"/><stop offset=".6" stop-color="#1F7A58"/><stop offset="1" stop-color="#176B4D"/></linearGradient>
<radialGradient id="lt260" cx="14%" cy="16%" r="80%"><stop offset="0" stop-color="#FFEBB5" stop-opacity=".34"/><stop offset="1" stop-color="#FFEBB5" stop-opacity="0"/></radialGradient>
<radialGradient id="vg260" cx="50%" cy="50%" r="75%"><stop offset=".6" stop-color="#031A11" stop-opacity="0"/><stop offset="1" stop-color="#031A11" stop-opacity=".5"/></radialGradient>
<filter id="sand260" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" seed="7"/><feColorMatrix type="saturate" values="0"/></filter>
<mask id="m260" maskUnits="userSpaceOnUse" x="0" y="0" width="1080" height="1350"><rect width="1080" height="1350" fill="#fff"/>{sil2}</mask>
<filter id="blk260" x="-20%" y="-20%" width="140%" height="140%"><feColorMatrix values="0 0 0 0 .01  0 0 0 0 .08  0 0 0 0 .05  0 0 0 1 0"/><feGaussianBlur stdDeviation="7"/></filter>
</defs>
<!-- 场地：硬地球场，内场浅绿、场外深绿，白线是边线和底线的交角 -->
<rect width="{W}" height="{H}" fill="#0D4A35"/>
<rect x="0" y="0" width="950" height="1075" fill="url(#in260)"/>
<rect width="{W}" height="{H}" filter="url(#sand260)" opacity=".2" style="mix-blend-mode:overlay"/>
<g fill="#F4EFE0" opacity=".93"><rect x="0" y="1075" width="1014" height="64"/><rect x="950" y="0" width="64" height="1139"/></g>
<rect width="{W}" height="{H}" fill="url(#lt260)"/>
<rect width="{W}" height="{H}" fill="url(#vg260)"/>
<g stroke="{cream}" stroke-width="2" opacity=".22" fill="none"><rect x="48" y="48" width="984" height="1254"/></g>
<g fill="{cream}" font-family="{SANS}" font-weight="600" font-size="16" letter-spacing="9" opacity=".85">
 <text x="84" y="104">NANBANQIU  /  VOL.02</text><text x="920" y="104" text-anchor="end">MELBOURNE</text>
</g>
<text x="80" y="262" font-family="{SERIF}" font-weight="900" font-size="104" letter-spacing="2" fill="{cream}">一个人练，</text>
<text x="80" y="372" font-family="{SERIF}" font-weight="900" font-size="104" letter-spacing="2" fill="{cream}">不如<tspan fill="{lime}">两个人</tspan>打。</text>
<text x="86" y="428" font-family="{SANS}" font-size="22" letter-spacing="5" fill="{cream}" opacity=".85">在墨尔本，找一个水平差不多的球搭子。</text>
<!-- 平放的拍子，光从左上来，影子落在右下 -->
<g filter="url(#blk260)" opacity=".42" transform="translate(20 26)">{r1}{r2}</g>
<g mask="url(#m260)">{r1}</g>{r2}
<ellipse cx="552" cy="630" rx="38" ry="12" fill="#031A11" opacity=".4" filter="url(#bl6)"/>
{ball('c260', 540, 610, 42, -30)}
{footer.mark(1262, '#fff', 0.85)}
{grain(.16)}'''
    return page(body)
