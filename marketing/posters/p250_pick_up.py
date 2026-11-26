from lib import *
import footer

META = dict(
    id=250, slug='pick-up', title='捡球', lines=['一个人练，', '不如两个人打。'],
    style=['排版', '大实话', '生活瞬间'], tone='亮色', demo=False,
    concept='一个人练发球，球打完了，满场都是球，剩下的时间在弯腰捡。两个人打，球会自己飞回来。打过球的人一眼就懂的大实话。',
    use='小红书上线引导；讲「找个搭子」，不讲道理，只讲一个人练的真相',
)


def svg():
    rnd = random.Random(250)
    fx, fy = 790, 1070
    keep = [(fx - 70, fy - 70, 130), (fx - 100, fy - 10, 60)]
    pts = []
    for _ in range(9000):
        y = rnd.uniform(430, 1125)
        x = rnd.uniform(14, 1066)
        r = 14 + (y - 430) / 695 * 18
        if any(math.hypot(x - kx, y - ky) < kr + r for kx, ky, kr in keep):
            continue
        # 上稀下密：越靠上越容易被跳过
        if rnd.random() > .04 + .96 * ((y - 430) / 695) ** 1.7:
            continue
        if all(math.hypot(x - px, (y - py) * 1.15) > r + pr + 3 for px, py, pr in pts):
            pts.append((x, y, r))
    pts.sort(key=lambda p: p[1])
    field = ''.join(
        f'<ellipse cx="{x + 3:.0f}" cy="{y + r * .82:.0f}" rx="{r * .95:.0f}" ry="{r * .26:.0f}" fill="#04180F" opacity=".3"/>'
        f'<use href="#bl250" transform="translate({x:.0f} {y:.0f}) scale({r / 100:.3f}) rotate({rnd.randint(0, 179)})"/>'
        for x, y, r in pts)
    body = f'''
<defs>
<linearGradient id="bg250" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2A8C69"/><stop offset=".5" stop-color="#176B4D"/><stop offset="1" stop-color="#0E5139"/></linearGradient>
<radialGradient id="bk250" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="#E6F77A"/><stop offset=".55" stop-color="#C6EA3D"/><stop offset="1" stop-color="#9CC428"/></radialGradient>
<g id="bl250"><circle r="100" fill="url(#bk250)"/><clipPath id="bc250"><circle r="100"/></clipPath>
<g clip-path="url(#bc250)" fill="none" stroke="#F7F3DA" stroke-width="11" stroke-linecap="round" opacity=".9"><path d="M-70 -80 C-30 -36 -30 36 -70 80"/><path d="M70 -80 C30 -36 30 36 70 80"/></g></g>
</defs>
<rect width="{W}" height="{H}" fill="url(#bg250)"/>
{tag('NANBANQIU · MELBOURNE', 84, 120)}
<text x="84" y="262" font-family="{SERIF}" font-weight="900" font-size="100" fill="#F7EBD6" opacity=".6" letter-spacing="2">一个人练，</text>
<text x="84" y="382" font-family="{SERIF}" font-weight="900" font-size="100" fill="#F7EBD6" letter-spacing="2">不如两个人打。</text>
{field}
<ellipse cx="{fx - 10}" cy="{fy + 4}" rx="110" ry="11" fill="#04180F" opacity=".35"/>
<g stroke-linecap="round" fill="none">
<path d="M{fx - 6} {fy - 98} L{fx - 20} {fy - 6}" stroke="#2E3A5C" stroke-width="15"/><path d="M{fx + 6} {fy - 98} L{fx + 26} {fy - 6}" stroke="#2E3A5C" stroke-width="15"/>
<ellipse cx="{fx - 24}" cy="{fy - 2}" rx="18" ry="7" fill="#FFFFFF" stroke="none"/><ellipse cx="{fx + 30}" cy="{fy - 2}" rx="18" ry="7" fill="#FFFFFF" stroke="none"/>
<path d="M{fx} {fy - 100} L{fx - 70} {fy - 132}" stroke="#F7A04A" stroke-width="40"/>
<path d="M{fx - 66} {fy - 124} L{fx - 92} {fy - 40}" stroke="#E8923C" stroke-width="12"/>
</g>
<circle cx="{fx - 96}" cy="{fy - 150}" r="19" fill="#E8B48A"/><path d="M{fx - 114} {fy - 156} Q{fx - 98} {fy - 178} {fx - 78} {fy - 154} Z" fill="#0B3B2A"/>
<use href="#bl250" transform="translate({fx - 98} {fy - 20}) scale(.2)"/>
{sub('两个人打，球会自己飞回来。', 540, 1190, 34, '#F7EBD6', .92, 6, 'middle')}
{footer.mark(1284, '#fff')}
{grain(.15)}'''
    return page(body)
