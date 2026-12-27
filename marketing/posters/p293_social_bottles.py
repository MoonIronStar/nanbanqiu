from lib import *
from social_concept import wrap, title, foot

META = dict(id=293, slug='social-bottles', title='先认水壶，再认人', lines=['先认水壶，再认人。'],
            style=['Club Social', '静物', '长椅'], tone='浅色', demo=False, size='3:4',
            concept='球场长椅上一排各不相同的水壶、毛巾和一筒球：一场 Social 来了哪些人', use='Club Social 正式站开启后发')

B = 990   # 长椅座面


def body(x, w, h, c, neck=.5, r=26, cap='#2B3A3A', ch=30):
    l, t = x - w / 2, B - h
    o = f'<ellipse cx="{x + w * .55}" cy="{B + 3}" rx="{w * .9}" ry="11" fill="#3B2312" opacity=".28" filter="url(#bl6)"/>'
    o += f'<rect x="{x - w * neck / 2}" y="{t - 20}" width="{w * neck}" height="40" fill="{c}"/>'
    o += f'<rect x="{l}" y="{t}" width="{w}" height="{h}" rx="{r}" fill="{c}"/>'
    o += f'<rect x="{l}" y="{t}" width="{w}" height="{h}" rx="{r}" fill="url(#cyl)"/>'
    o += f'<rect x="{x - w * neck / 2 - 6}" y="{t - 20 - ch}" width="{w * neck + 12}" height="{ch}" rx="9" fill="{cap}"/><rect x="{x - w * neck / 2 - 6}" y="{t - 20 - ch}" width="{w * neck + 12}" height="{ch}" rx="9" fill="url(#cyl)"/>'
    return o


def svg():
    o = ('<defs><linearGradient id="cyl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".1"/><stop offset=".24" stop-color="#fff" stop-opacity=".42"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient>'
         '<linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F6EEDC"/><stop offset="1" stop-color="#F2E4C6"/></linearGradient>'
         '<linearGradient id="sun" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFE7B0" stop-opacity=".55"/><stop offset="1" stop-color="#FFE7B0" stop-opacity="0"/></linearGradient></defs>')
    o += '<rect width="1080" height="1440" fill="url(#wall)"/><path d="M0 0H520L1080 800V1010H760Z" fill="url(#sun)"/>'
    # 绿色挡风布
    o += f'<rect y="450" width="1080" height="{1440 - 450}" fill="#176B4D"/><rect y="450" width="1080" height="16" fill="#F7F0DC"/>'
    o += ''.join(f'<circle cx="{x}" cy="488" r="6" fill="#0E5139"/>' for x in range(54, 1080, 108))
    o += ''.join(f'<path d="M{x} 512Q{x + 14} 850 {x - 4} 1170" stroke="#fff" stroke-width="30" opacity=".035" fill="none"/>' for x in range(100, 1080, 190))
    o += '<path d="M0 610L380 450H760L0 920Z" fill="#8FD0A8" opacity=".12"/>'
    # 地面 + 长椅
    o += '<rect y="1160" width="1080" height="280" fill="#0E5139"/><path d="M0 1224H1080" stroke="#F7F0DC" stroke-width="7" opacity=".85"/>'
    o += '<g transform="translate(540 1172) scale(1.07) translate(-540 -1172)">'
    for x in (150, 930):
        o += f'<ellipse cx="{x + 40}" cy="1172" rx="62" ry="11" fill="#04180F" opacity=".4" filter="url(#bl6)"/><rect x="{x - 14}" y="{B + 40}" width="28" height="132" fill="#33443D"/>'
    o += f'<path d="M40 {B + 52}H1040V{B + 92}H40Z" fill="#04180F" opacity=".25" filter="url(#bl14)"/>'
    o += f'<rect x="44" y="{B}" width="992" height="26" rx="6" fill="#DBA05C"/><rect x="44" y="{B + 26}" width="992" height="30" rx="6" fill="#B87A3E"/><path d="M60 {B + 9}H430M520 {B + 15}H1010" stroke="#A96C34" stroke-width="2" opacity=".55"/>'
    # 水壶们
    o += body(118, 82, 236, '#E8643C', .5, 30, '#FBF1DC')
    o += body(236, 108, 172, '#F4F1E8', .42, 40, '#176B4D', 24) + '<path d="M290 850q42 10 34 62t-34 56" fill="none" stroke="#D8D3C2" stroke-width="15" stroke-linecap="round"/>'
    o += body(362, 70, 300, '#8FB8D8', .56, 24, '#24506E') + f'<rect x="327" y="792" width="70" height="66" fill="#F7F0DC"/><text x="362" y="836" text-anchor="middle" font-family="{SANS}" font-weight="700" font-size="25" fill="#24506E">阿明</text>'
    o += body(486, 100, 214, '#F2B134', .46, 20, '#2B3A3A') + '<path d="M462 776v-24q24-30 48 0v24" fill="none" stroke="#2B3A3A" stroke-width="11"/>'
    # 一筒球
    o += f'<ellipse cx="640" cy="{B + 3}" rx="70" ry="11" fill="#3B2312" opacity=".28" filter="url(#bl6)"/><rect x="576" y="732" width="104" height="{B - 732}" rx="14" fill="#DCEBD8" opacity=".55"/>'
    for i, cy in enumerate((942, 858, 774)): o += ball(f'c{i}', 628, cy, 43, rot=-30 + i * 37)
    o += f'<rect x="576" y="732" width="104" height="{B - 732}" rx="14" fill="url(#cyl)" opacity=".8"/><rect x="570" y="712" width="116" height="26" rx="8" fill="#B9C4BC"/>'
    o += body(748, 74, 250, '#C9CFD1', .52, 34, '#E8643C')
    # 搭着的毛巾
    o += f'<path d="M806 {B - 18}Q860 {B - 34} 930 {B - 16}L936 {B + 4}L940 {B + 128}Q900 {B + 142} 846 {B + 130}L842 {B + 4}H806Z" fill="#F7F0DC"/><path d="M842 {B + 84}L939 {B + 88}M841 {B + 104}L940 {B + 108}" stroke="#E8643C" stroke-width="10"/><path d="M842 {B + 2}L936 {B + 2}" stroke="#D9CFB4" stroke-width="5"/>'
    o += body(978, 76, 190, '#C6607A', .6, 36, '#F7F0DC', 26)
    o += '</g>'
    o += title('先认水壶，再认人。', '一晚上轮几局，名字就记住了', '#0B3B2A', '#3F6B57', y=235, size=72)
    o += foot()
    o += grain(.12, light=True)
    return wrap(o, '#F6EEDC')
