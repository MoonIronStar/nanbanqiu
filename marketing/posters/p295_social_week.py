from lib import *
from social_concept import wrap, title, foot

META = dict(id=295, slug='social-week', title='周二没空，还有周五', lines=['周二没空？还有周五。'],
            style=['Club Social', '一周七片场', '几何'], tone='浅色', demo=False, size='3:4',
            concept='一周七天是七片颜色不同的球场，周五那片有球在飞', use='Club Social 正式站开启后发')

# 天, x, y, w, h, 场内, 外场
TILES = [('周一', 72, 360, 303, 360, '#2F8A6E', '#176B4D'), ('周二', 389, 360, 303, 360, '#D9D3C1', '#E9E4D5'),
         ('周三', 706, 360, 302, 360, '#3D7FB0', '#24506E'), ('周四', 72, 734, 303, 360, '#D9774A', '#B4532F'),
         ('周五', 389, 734, 619, 360, '#3FA474', '#0E5139'), ('周六', 72, 1108, 462, 150, '#E5B04A', '#C58A2C'),
         ('周日', 548, 1108, 460, 150, '#8A78A8', '#665587')]


def court(x, y, w, h, c, line, land):
    if land:
        ix, iy, iw, ih = x + 92, y + 20, w - 112, h - 40
        d = f'M{ix} {iy + ih * .13}H{ix + iw}M{ix} {iy + ih * .87}H{ix + iw}M{ix + iw * .27} {iy + ih * .13}V{iy + ih * .87}M{ix + iw * .73} {iy + ih * .13}V{iy + ih * .87}M{ix + iw * .27} {iy + ih / 2}H{ix + iw * .73}'
        net = f'M{ix + iw / 2} {iy - 9}V{iy + ih + 9}'
    else:
        ix, iy, iw, ih = x + 46, y + 56, w - 92, h - 84
        d = f'M{ix + iw * .13} {iy}V{iy + ih}M{ix + iw * .87} {iy}V{iy + ih}M{ix + iw * .13} {iy + ih * .27}H{ix + iw * .87}M{ix + iw * .13} {iy + ih * .73}H{ix + iw * .87}M{ix + iw / 2} {iy + ih * .27}V{iy + ih * .73}'
        net = f'M{ix - 10} {iy + ih / 2}H{ix + iw + 10}'
    return (f'<rect x="{ix}" y="{iy}" width="{iw}" height="{ih}" fill="{c}"/><g fill="none" stroke="{line}" stroke-width="3"><rect x="{ix}" y="{iy}" width="{iw}" height="{ih}"/><path d="{d}"/></g>'
            f'<path d="{net}" stroke="{line}" stroke-width="7" stroke-linecap="round"/>')


def svg():
    o = '<rect width="1080" height="1440" fill="#F5EFE0"/>'
    for day, x, y, w, h, c, apron in TILES:
        off = day == '周二'
        ink, line = ('#8B846E', '#F8F5EA') if off else ('#FFF8E6', '#FFF8E6')
        o += f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="18" fill="{apron}"/>' + court(x, y, w, h, c, line, w > 400)
        ty = y + h / 2 + 11 if w > 400 else y + 40
        tx = x + 46 if w > 400 else x + w / 2 + 3
        o += f'<text x="{tx}" y="{ty}" text-anchor="middle" font-family="{SERIF}" font-weight="700" font-size="28" letter-spacing="4" fill="{ink}">{day}</text>'
    # 周五：球过网
    o += '<path d="M548 1010Q690 750 872 868" fill="none" stroke="#FFFBD0" stroke-width="4" stroke-dasharray="1 15" stroke-linecap="round"/>'
    o += '<ellipse cx="898" cy="926" rx="30" ry="10" fill="#04180F" opacity=".35"/>' + ball('wk', 882, 880, 34)
    o += title('周二没空？还有周五。', '哪家哪天开 Social，一页看完', '#0B3B2A', '#3F6B57', y=205)
    o += foot('#0B3B2A', '#F5EFE0')
    o += grain(.1, light=True)
    return wrap(o, '#F5EFE0')
