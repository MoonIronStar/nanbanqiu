"""黄昏球场元素（29 号「日落之前」抽出，元素库 S-01…S-06）。
默认参数 = 定稿样式，按默认值依次叠起来与 29 号逐像素一致；要改样式另起 xxx_v2。同一张图里同一元素用两次时换 gid。
叠放顺序：dusk_sky → ball_sunset → gulls → dusk_court（盖住落日下半）→ soft_net → net_posts。"""
from lib import W, H, persp
from . import layer, A

SKY = (('0', '#0B3B2A'), ('.3', '#3C6B58'), ('.55', '#E39A72'), ('.68', '#F2B134'), ('1', '#FFD977'))
GULLS = ((250, 560, 1.1), (320, 520, .8), (870, 470, .9), (800, 520, .6), (190, 610, .6))   # (x, y, 大小)


@layer
def dusk_sky(gid='29', stops=SKY):
    """【S-01 黄昏天空】整幅渐变：深绿 → 暖橙 → 浅金。stops=((offset, 色), ...)。"""
    s = ''.join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in stops)
    return A(f'<defs><linearGradient id="sk{gid}" x1="0" y1="0" x2="0" y2="1">{s}</linearGradient></defs>'
             f'<rect width="{W}" height="{H}" fill="url(#sk{gid})"/>', top=stops[0][1])


@layer
def ball_sunset(x=540, y=790, r=210, gid='29'):
    """【S-02 网球落日】带球缝的暖色网球太阳 + 大范围光晕；下半部分由球场盖住就是「半沉」。"""
    return A(f'''<defs><radialGradient id="sun{gid}" cx="38%" cy="32%" r="80%"><stop offset="0" stop-color="#FFF6CF"/><stop offset=".6" stop-color="#FFD978"/><stop offset="1" stop-color="#F29A3A"/></radialGradient></defs>
<circle cx="{x}" cy="{y}" r="{r*2.1:.0f}" fill="#FFD977" opacity=".35" filter="url(#bl60)"/>
<circle cx="{x}" cy="{y}" r="{r}" fill="url(#sun{gid})"/>
<clipPath id="sc{gid}"><circle cx="{x}" cy="{y}" r="{r}"/></clipPath>
<g clip-path="url(#sc{gid})"><g transform="translate({x} {y}) rotate(-22) scale({r/100})" fill="none" stroke="#FFF8DC" stroke-width="7" stroke-linecap="round" opacity=".85"><path d="M-67 -74 C-30 -34 -30 34 -67 74"/><path d="M67 -74 C30 -34 30 34 67 74"/></g></g>''', light=(x, y))


@layer
def gulls(birds=GULLS, color='#0B3B2A'):
    """【S-03 远处飞鸟】一笔「～」形小鸟，birds=((x, y, 大小), ...)。"""
    return A(''.join(f'<path transform="translate({x} {y}) scale({s})" d="M-14 0 Q-7 -9 0 0 Q7 -9 14 0" fill="none" stroke="{color}" stroke-width="3" stroke-linecap="round"/>'
                     for x, y, s in birds))


@layer
def dusk_court(horizon=880, gid='29', lines=(0, .35, 1)):
    """【S-04 黄昏球场】深绿地面渐变 + 地平线暖光 + 透视场地线。lines：横线位置（0 近端底线，1 远端）；网后那条默认不画。"""
    P = lambda t: persp(t, -120, 1200, 1340, horizon + 8, 360, 720)
    ln = ''
    for t in lines:
        y, l, r = P(t); ln += f'<path d="M{l:.0f} {y:.0f} L{r:.0f} {y:.0f}"/>'
    y0, l0, r0 = P(0); y1, l1, r1 = P(1)
    ln += f'<path d="M{l0:.0f} {y0:.0f} L{l1:.0f} {y1:.0f} M{r0:.0f} {y0:.0f} L{r1:.0f} {y1:.0f} M540 {y0:.0f} L540 {y1:.0f}"/>'
    return A(f'''<defs><linearGradient id="gr{gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2B5A3D"/><stop offset=".2" stop-color="#0E4A33"/><stop offset="1" stop-color="#04180F"/></linearGradient></defs>
<path d="M0 {horizon} H1080 V1350 H0 Z" fill="url(#gr{gid})"/>
<ellipse cx="540" cy="{horizon+22}" rx="420" ry="26" fill="#FFD977" opacity=".5" filter="url(#bl14)"/>
<g stroke="#F6D9A8" stroke-width="3" fill="none" opacity=".35" stroke-linecap="round">{ln}</g>''', ground=horizon)


@layer
def soft_net(x0=86, x1=994, edge=1004, sag=1040, base=1106, color='#E9E4CF', mesh_op=.26, band_op=.42, cell=16):
    """【S-05 淡白垂弧球网】透气细网眼 + 淡网带，网口自然下垂（edge 两端高度，sag 弧线控制点，越大垂得越多），网底平直。
    x0 / x1 对着两根网柱内沿，柱外不挂网。"""
    top = lambda x: edge + (sag - edge) * 2 * (x - x0) / (x1 - x0) * (1 - (x - x0) / (x1 - x0))
    mix = lambda v, f: v + (base - v) * f
    curve = lambda f: f'M{x0} {mix(edge, f):.1f} Q{(x0 + x1) // 2} {mix(sag, f):.1f} {x1} {mix(edge, f):.1f}'
    mesh = ''.join(f'M{x} {top(x):.1f} V{base}' for x in range(x0 + 6, x1, cell)) + ''.join(curve(i / 6) for i in range(1, 6))
    return A(f'''<path d="{mesh}" fill="none" stroke="{color}" stroke-width="1.2" opacity="{mesh_op}"/>
<path d="M{x0} {base} H{x1}" stroke="{color}" stroke-width="1.6" opacity=".28"/>
<path d="{curve(0)}" fill="none" stroke="{color}" stroke-width="9" opacity="{band_op}"/>''', ground=base)


@layer
def net_posts(xs=(70, 994), y=960, w=16, h=190, color='#020F09', op=.42):
    """【S-06 淡黑网柱】两根半透明圆角柱，xs 为各柱左沿；默认与 soft_net 对齐。"""
    r = ''.join(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6"/>' for x in xs)
    return A(f'<g fill="{color}" opacity="{op}">{r}</g>', ground=y + h)
