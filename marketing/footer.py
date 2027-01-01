"""海报落款模板：一次写好，以后出图一行调用，不用每次重画。

两类落款（先选类型，再选样式）：
 A. 纯 logo（无底栏）   mark(...)           —— 直接落在海报底部，最极简。
 B. 弧形尾部底栏        with_footer(body, kind, ...) —— 底栏顶边是一道缓弧，logo 在栏内。

用法（海报 svg() 里）：
    body = f'...海报内容...'                       # 不要再自己放 wordmark
    return page(with_footer(body, 'glass-dark'))   # 底栏
    # 或：return page(body + mark(1262, '#fff'))   # 纯 logo

底栏样式 kind（都是同一个弧形，只换材质，海报怎么变都能配）：
    glass-dark   磨砂玻璃·深色：把海报自己的底部放大模糊后压深绿，颜色跟着海报走（深色/彩色海报首选）
    glass-light  磨砂玻璃·奶油：同上但压奶油，字深绿（浅色/亮色海报首选）
    solid        纯深绿（原来的样子，最稳）
    cream        纯奶油，字深绿
    lime         荧光黄绿，字深绿（活泼、节日、亮色）
    fade         无边缘渐隐：底部自然暗下去，没有弧线（想要“没有栏”的栏）
不会选就 glass-dark（深色底）/ glass-light（浅色底）。

 D. 「左上角落款」top_lockup(...) —— 左上角 `南伴球  www.NanBanQiu.app` + 一条细线（11-26 所有者定稿，15 号雷达）。
    字号 21、不透明度 .92、网址不单独压暗；细线比文字右端**多出 12px（约 3%）**——刚好齐平反显短，略长像有意留的呼吸。
    用法：<g fill="#F7EBD6">{top_lockup()}</g>；换字号 / 位置 / 多出量都是参数，线长按字宽自动算，不用手量。
 C. 「邀球角标」qr_corner(dark=True)  —— 右上角贴合底色的透明底二维码 + 一行「一起打网球」，
    和上面 A / B 叠用（底部落款不动）。深色海报 dark=True（奶白码点），浅色海报 dark=False（深绿码点）。
    用法：return page(body + mark(1262, '#fff') + qr_corner(dark=True))
    细节、备选样式、生成命令见 marketing/qr/README.md。
"""
from lib import W, H, SANS, C

Y0 = 1176        # 底栏弧线最高点（中间）
RISE = 36        # 弧度：两侧比中间低这么多（0 = 直线）

# 每个样式：字色、点描边色、底栏色渐变、磨砂模糊、顶边高光
KINDS = {
    'glass-dark':  dict(ink='#fff', ring='#0B3B2A', tint=('#0B3B2A', .50, .78), blur=22, edge='#fff', edge_op=.28),
    'glass-light': dict(ink='#0B3B2A', ring='#F3EBDD', tint=('#F7EBD6', .55, .82), blur=22, edge='#fff', edge_op=.6),
    'solid':       dict(ink='#fff', ring='#0B3B2A', tint=('#0E5139', 1, 1), blur=0, edge='#fff', edge_op=.12),
    'cream':       dict(ink='#0B3B2A', ring='#F3EBDD', tint=('#F7EBD6', 1, 1), blur=0, edge='#fff', edge_op=0),
    'lime':        dict(ink='#0B3B2A', ring='#C6EA3D', tint=('#C6EA3D', 1, 1), blur=0, edge='#fff', edge_op=.35, dots='#0B3B2A'),
    'fade':        dict(ink='#fff', ring='#0B3B2A', tint=('#04180F', 0, .86), blur=0, edge='#fff', edge_op=0, flat=True),
}


def mark(cy=1262, color='#fff', size=1.0, sub=False, ring='#0B3B2A', dots='#C6EA3D', op=1, shadow=None):
    """纯 logo：双球 + 「南伴球」。默认极简（无英文行）。size 1.0 = 40 号字，0.8 更克制。
    小球不描边（01-01 所有者：浅底上会变成黑圈）；ring 只为兼容旧调用，已不起作用。
    shadow：深色字压在浅色图上看不清时开（默认：白字自动加一圈柔影，深字不加）。"""
    s = size
    sh = (color == '#fff') if shadow is None else shadow
    flt = ('<defs><filter id="nbqsh" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="5"/></filter></defs>'
           f'<g filter="url(#nbqsh)" opacity=".42" fill="#04180F"><text x="540" y="{cy + 22 * s:.0f}" text-anchor="middle" font-family="{SANS}" font-weight="700" font-size="{40 * s:.0f}" letter-spacing="{14 * s:.0f}">南伴球</text></g>') if sh else ''
    en = (f'<text x="540" y="{cy + 52 * s:.0f}" text-anchor="middle" font-family="{SANS}" font-weight="500" font-size="{15 * s:.0f}" '
          f'letter-spacing="9" opacity=".7">NANBANQIU · MELBOURNE</text>') if sub else ''
    return f'''{flt}
<g opacity="{op}" fill="{color}">
 <g transform="translate(540 {cy - 26 * s:.0f}) scale({s})">
   <circle cx="-14" cy="-4" r="11" fill="{dots}"/><circle cx="6" cy="8" r="7" fill="{dots}"/>
 </g>
 <text x="540" y="{cy + 22 * s:.0f}" text-anchor="middle" font-family="{SANS}" font-weight="700" font-size="{40 * s:.0f}" letter-spacing="{14 * s:.0f}">南伴球</text>{en}
</g>'''


def qr_corner(dark=True, **kw):
    """邀球角标：官网二维码（右上角）。dark：海报右上角偏深 → True；偏浅 → False。"""
    from footer_qr import top_qr, CREAM, DEEP
    return top_qr(CREAM if dark else DEEP, **kw)


def _bar_path(y0=Y0, rise=RISE):
    return f'M0 {y0 + rise} Q540 {y0 - rise} {W} {y0 + rise} L{W} {H} L0 {H} Z'


def with_footer(body, kind='glass-dark', size=1.0, sub=False, y0=Y0, rise=RISE, cy=None):
    """把海报内容 body 套上弧形底栏。body 里别再放 wordmark。kind 也可写 'auto-dark' / 'auto-light'（按海报底色深浅选磨砂）。"""
    kind = {'auto-dark': 'glass-dark', 'auto-light': 'glass-light'}.get(kind, kind)
    k = KINDS[kind]
    cy = cy or (y0 + rise + (H - y0 - rise) // 2 + 10)   # 栏内垂直居中偏下一点
    path = _bar_path(y0, rise)
    col, a0, a1 = k['tint']
    top = y0 - rise // 2
    blur = f'''<g clip-path="url(#nbqbar)"><use href="#nbqscene" filter="url(#nbqfb)"/></g>''' if k['blur'] else ''
    grad_stops = (f'<stop offset="0" stop-color="{col}" stop-opacity="{a0}"/><stop offset="1" stop-color="{col}" stop-opacity="{a1}"/>')
    if k.get('flat'):   # fade：从透明渐隐到深色，整块矩形，没有弧线
        bar = (f'<defs><linearGradient id="nbqbg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{col}" stop-opacity="0"/>'
               f'<stop offset="1" stop-color="{col}" stop-opacity="{a1}"/></linearGradient></defs>'
               f'<rect x="0" y="{y0 - 60}" width="{W}" height="{H - y0 + 60}" fill="url(#nbqbg)"/>')
        edge = ''
    else:
        bar = (f'<defs><linearGradient id="nbqbg" x1="0" y1="0" x2="0" y2="1">{grad_stops}</linearGradient></defs>'
               f'<path d="{path}" fill="url(#nbqbg)"/>')
        edge = (f'<path d="M0 {y0 + rise} Q540 {y0 - rise} {W} {y0 + rise}" fill="none" stroke="{k["edge"]}" stroke-opacity="{k["edge_op"]}" stroke-width="1.5"/>'
                if k['edge_op'] else '')
    defs = (f'<defs><clipPath id="nbqbar"><path d="{path}"/></clipPath>'
            f'<filter id="nbqfb" filterUnits="userSpaceOnUse" x="-40" y="{y0 - 40}" width="{W + 80}" height="{H - y0 + 80}">'
            f'<feGaussianBlur stdDeviation="{k["blur"] or 1}" edgeMode="duplicate"/><feColorMatrix type="saturate" values="1.25"/></filter></defs>') if k['blur'] else ''
    m = mark(cy, k['ink'], size, sub, k['ring'], k.get('dots', '#C6EA3D'), shadow=False)
    return f'<g id="nbqscene">{body}</g>{defs}{blur}{bar}{edge}{m}'


# ---- 预览：python3 footer.py → /tmp/footer_sheet.jpg（5 种样式 × 3 种背景，一眼看出是否通用）----
if __name__ == '__main__':
    import sys, os
    from lib import page, ball
    backs = {
        'deep': ('#0F4A36', '#04120C', '#fff'),
        'cream': ('#F7EBD6', '#E8D6B0', C['deep']),
        'sunset': ('#F2B134', '#E8643C', '#fff'),
    }
    cells = []
    for bn, (c1, c2, _) in backs.items():
        for kd in ['plain', 'glass-dark', 'glass-light', 'solid', 'cream', 'lime', 'fade']:
            b = (f'<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{c1}"/><stop offset="1" stop-color="{c2}"/></linearGradient></defs>'
                 f'<rect width="{W}" height="{H}" fill="url(#g)"/>'
                 f'<text x="80" y="300" font-family="serif" font-size="90" font-weight="700" fill="{backs[bn][2]}">{kd}</text>'
                 + ball('p', 760, 1000, 90) + f'<rect x="0" y="1100" width="{W}" height="80" fill="#fff" opacity=".18"/>')
            cells.append((bn + ' · ' + kd, page(b + mark(1262, backs[bn][2], ring=C['deep'])) if kd == 'plain' else page(with_footer(b, kd))))
    from playwright.sync_api import sync_playwright
    from PIL import Image
    import io
    pre = '/opt/pw-browsers/chromium'
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path=pre, args=['--no-sandbox']) if os.path.exists(pre) else p.chromium.launch()
        pg = br.new_page(viewport={'width': W, 'height': H})
        ims = []
        for name, html in cells:
            pg.set_content(html); pg.wait_for_timeout(200)
            ims.append(Image.open(io.BytesIO(pg.screenshot(clip={'x': 0, 'y': 1000, 'width': W, 'height': 350}))).resize((540, 175)))
        br.close()
    sheet = Image.new('RGB', (540 * 3 + 20, 175 * 7 + 60), '#222')
    for i, im in enumerate(ims):
        r, c = i % 7, i // 7
        sheet.paste(im, (c * 550, r * 185))
    sheet.save(sys.argv[1] if len(sys.argv) > 1 else '/tmp/footer_sheet.jpg', quality=88)


def top_lockup(x=84, y=86, size=21, overshoot=12, url='www.NanBanQiu.app', color='#F7EBD6', op=.92, rule_op=.26, gap=16, ls=4):
    """左上角落款：`南伴球` + 网址一行，下面一条细线。细线右端 = 文字右端 + overshoot（默认 12px ≈ 3%，所有者 11-26 定）。
    文字宽度用思源黑体 Medium 实测（缺字体时按字号估算），再扣掉末字右侧留白 ≈ 0.15×字号，与像素实测一致（21px 时文字右端 454、线 466）。"""
    try:
        from PIL import ImageFont
        ft = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Medium.ttc', size, index=2)
        adv = lambda t: sum(ft.getlength(c) + ls for c in t)
    except Exception:
        adv = lambda t: sum((size if ord(c) > 255 else size * .6) + ls for c in t)
    end = x + adv('南伴球') + gap + adv(url) - ls - .15 * size
    ry = y + 20
    return (f'<text x="{x}" y="{y}" font-family="{SANS}" font-size="{size}" font-weight="500" letter-spacing="{ls}" fill="{color}" opacity="{op}">南伴球<tspan dx="{gap}">{url}</tspan></text>'
            f'<line x1="{x}" y1="{ry}" x2="{end + overshoot:.0f}" y2="{ry}" stroke="{color}" stroke-opacity="{rule_op}" stroke-width="1"/>')
