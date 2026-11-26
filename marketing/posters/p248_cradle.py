from lib import *
import footer

META = dict(
    id=248, slug='cradle', title='牛顿摆', lines=['一个人练，', '不如两个人打。'],
    style=['排版', '物件', '极简'], tone='深色', demo=False,
    concept='五颗网球挂成牛顿摆：中间三颗不动当球网，两头各被拉起一颗，一来一回，咔哒作响。对打的节奏，用桌上那件玩具说完。',
    use='小红书上线引导主图；讲「两个人才打得起来」',
)


def svg():
    random.seed(248)
    r, L, TOP, REST = 58, 400, 540, 940
    th = math.radians(24)
    P = [308, 424, 540, 656, 772]

    def attach(px, c):
        d = math.hypot(px - c[0], TOP - c[1])
        return (c[0] + (px - c[0]) / d * r, c[1] + (TOP - c[1]) / d * r)

    pos = []
    for i, px in enumerate(P):
        if i == 0:
            pos.append((px - L * math.sin(th), TOP + L * math.cos(th)))
        elif i == 4:
            pos.append((px + L * math.sin(th), TOP + L * math.cos(th)))
        else:
            pos.append((px, REST))
    strings = ''
    for px, c in zip(P, pos):
        a = attach(px, c)
        strings += f'<path d="M{px - 30} {TOP} L{a[0]:.1f} {a[1]:.1f} M{px + 30} {TOP} L{a[0]:.1f} {a[1]:.1f}" stroke="#F7EBD6" stroke-width="2.2" opacity=".85"/>'
    balls = ''.join(ball(f'c{i}', c[0], c[1], r, -20 + i * 17) for i, c in enumerate(pos))
    sh = ''.join(f'<ellipse cx="{c[0]:.0f}" cy="1080" rx="50" ry="6" fill="#04180F" opacity="{.22 if 0 < i < 4 else .12}" filter="url(#bl6)"/>' for i, c in enumerate(pos))
    ghost = ''.join(f'<g opacity="{o}">{ball(f"g{i}{k}", px + s * L * math.sin(a), TOP + L * math.cos(a), r, 0)}</g>'
                    for i, (px, s) in ((0, (308, -1)), (1, (772, 1))) for k, (a, o) in enumerate(((th * .5, .16), (th * .78, .28))))
    arcs = (f'<path d="M308 {REST} A{L} {L} 0 0 1 {pos[0][0] - 0:.1f} {pos[0][1]:.1f}" fill="none" stroke="#F7EBD6" stroke-width="3" stroke-dasharray="2 12" stroke-linecap="round" opacity=".0"/>')
    body = f'''
<defs>
<radialGradient id="bg248" cx="50%" cy="62%" r="85%"><stop offset="0" stop-color="#2E9470"/><stop offset=".55" stop-color="#176B4D"/><stop offset="1" stop-color="#0E5139"/></radialGradient>
<linearGradient id="br248" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFDF2"/><stop offset="1" stop-color="#D9C9A3"/></linearGradient>
<radialGradient id="gl248" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#FFF3C8" stop-opacity=".30"/><stop offset="1" stop-color="#FFF3C8" stop-opacity="0"/></radialGradient>
</defs>
<rect width="{W}" height="{H}" fill="url(#bg248)"/>
<ellipse cx="540" cy="860" rx="520" ry="360" fill="url(#gl248)"/>
{tag('NANBANQIU · MELBOURNE', 84, 120)}
<text x="84" y="262" font-family="{SERIF}" font-weight="900" font-size="100" fill="#F7EBD6" opacity=".55" letter-spacing="2">一个人练，</text>
<text x="84" y="382" font-family="{SERIF}" font-weight="900" font-size="100" fill="#F7EBD6" letter-spacing="2">不如<tspan fill="#C6EA3D">两个人</tspan>打。</text>
<rect x="56" y="1076" width="968" height="22" rx="11" fill="url(#br248)"/>
<rect x="56" y="{TOP - 7}" width="14" height="{1076 - TOP + 6}" rx="7" fill="url(#br248)"/><rect x="1010" y="{TOP - 7}" width="14" height="{1076 - TOP + 6}" rx="7" fill="url(#br248)"/>
<rect x="56" y="{TOP - 8}" width="968" height="14" rx="7" fill="url(#br248)"/>
{sh}{ghost}{strings}{balls}
<g fill="none" stroke="#F7EBD6" stroke-width="3.5" stroke-linecap="round" opacity=".6"><path d="M476 880 l-8 -16"/><path d="M604 880 l8 -16"/></g>
{footer.mark(1274, '#fff')}
{grain(.15)}'''
    return page(body)
