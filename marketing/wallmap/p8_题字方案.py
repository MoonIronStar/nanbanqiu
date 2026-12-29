"""右上角标题的四个方案（只画右上角，拼一张图给所有者选）。左上角按所有者选的那版不动。
跑：python3 -B p8_题字方案.py 输出.png"""
import random, sys
import compose as C, 题字 as Z
from PIL import Image, ImageFont
INK, RED, SER, SAN = C.DEEP, '#A93B2A', f'font-family="{C.SERIF}"', f'font-family="{C.SANS}"'
def tx(s, x, y, z, w=500, sp=0, a='middle', c=INK, fam=SER, o=1): return f'<text x="{x}" y="{y}" {fam} font-size="{z}" font-weight="{w}" letter-spacing="{sp}" text-anchor="{a}" fill="{c}" opacity="{o}">{s}</text>'
col = lambda s, x, y, z, k=1.2, w=500: ''.join(tx(q, x, y + z * (.88 + k * i), z, w) for i, q in enumerate(s))
def ball(x, y, r): return f'<circle cx="{x}" cy="{y}" r="{r}" fill="#C8D23E"/><g fill="none" stroke="#FFFBEE" stroke-width="{r * .15}" stroke-linecap="round"><path d="M{x - r * .62} {y - r * .70}Q{x + r * .10} {y} {x - r * .62} {y + r * .70}"/><path d="M{x + r * .62} {y - r * .70}Q{x - r * .10} {y} {x + r * .62} {y + r * .70}"/></g>'
def seal(x, y, w, k=.3):                             # 朱印：原来的宋体字、缩小居中；印边不齐、有磕缺和漏朱，像用旧了的石印（所有者 12-29：别太整齐、太新）
    R, r, n, P = random.Random(7), w * .09, 9, []
    for a, b, c, d, nx, ny in ((x + r, y, x + w - r, y, 0, 1), (x + w, y + r, x + w, y + w - r, -1, 0), (x + w - r, y + w, x + r, y + w, 0, -1), (x, y + w - r, x, y + r, 1, 0)):
        for i in range(n + 1): q = R.uniform(0, .034) * w; P.append((a + (c - a) * i / n + nx * q, b + (d - b) * i / n + ny * q))
    m = [((p[0] + q[0]) / 2, (p[1] + q[1]) / 2) for p, q in zip(P, P[1:] + P[:1])]
    o = f'<path d="M{m[-1][0]:.2f} {m[-1][1]:.2f}' + ''.join(f'Q{p[0]:.2f} {p[1]:.2f} {q[0]:.2f} {q[1]:.2f}' for p, q in zip(P, m)) + 'Z" fill="#fff"/>'
    dot = lambda u, v, s, a: f'<ellipse cx="{x + w * u:.2f}" cy="{y + w * v:.2f}" rx="{w * s:.2f}" ry="{w * s * R.uniform(.5, .9):.2f}" transform="rotate({R.randrange(180)} {x + w * u:.2f} {y + w * v:.2f})" fill="#000" opacity="{a}"/>'
    o += ''.join(dot(*q, 1) for q in ((.985, .03, .05), (.0, .60, .026), (.03, .985, .04), (.62, 1.0, .028), (1.0, .70, .022), (.30, .0, .02)))                       # 磕缺：都在印边上，不碰字
    o += ''.join(dot(R.random(), R.random(), R.uniform(.004, .013), round(R.uniform(.25, .75), 2)) for _ in range(70))                                            # 漏朱：细点
    o += ''.join(tx(q, x + w * (.67 if i < 2 else .33), y + w * ((.32 if i % 2 == 0 else .68) + k * .36), w * k, 700, c='#000') for i, q in enumerate('二期上线'))      # 白文：字是镂空的，透出纸色
    return f'<mask id="yin" maskUnits="userSpaceOnUse" x="{x - 2}" y="{y - 2}" width="{w + 4}" height="{w + 4}">{o}</mask><rect x="{x - 1}" y="{y - 1}" width="{w + 2}" height="{w + 2}" fill="{RED}" opacity=".9" mask="url(#yin)"/>'
def qiu(k, x, y, z, r, dx=0, dy=0):                   # 「球」：右上那一点换成一颗网球
    CT = Z.contours(k, '球'); i = {'楷': 2, '行': 0}[k]; b = CT[i][1]; g, f = Z.glyph(k, '球', x, y, z, INK, drop=i); u, v, _ = f((b[0] + b[2]) / 2, (b[1] + b[3]) / 2); return g + ball(round(u + dx, 1), round(v + dy, 1), r)
g = lambda k, ch, x, y, z, rot=0: Z.glyph(k, ch, x, y, z, INK, rot=rot)[0]
def one():                                           # 点睛：网球场做主角，前后词退小
    o = ''.join(g('楷', c, 986, 92 + i * 52, 40) for i, c in enumerate('墨尔本公共')); o += g('楷', '网', 890, 126, 106) + qiu('楷', 888, 244, 116, 11, 3, -1) + g('楷', '场', 890, 366, 114)
    return o + ''.join(g('楷', c, 790, 300 + i * 52, 40) for i, c in enumerate('地图')) + seal(772, 388, 36)
def two():                                           # 现代：同一套宋体，靠大小和留白分主次
    o = ''.join(g('SemiBold', c, 884, 134 + i * 122, 108) for i, c in enumerate('网球场')) + col('墨尔本公共', 990, 79, 23, 1.42)
    return o + f'<line x1="990" y1="258" x2="990" y2="431" stroke="{INK}" stroke-width=".9" opacity=".55"/>' + col('地图', 792, 330, 23, 1.42) + seal(774, 397, 36)
def three():                                         # 行书题款：大小相间，行气贯通
    o = ''.join(g('行', c, x, y, z, r) for c, x, y, z, r in (('墨', 968, 118, 98, 0), ('尔', 974, 212, 70, 0), ('本', 966, 300, 82, 0), ('公', 868, 104, 52, 0), ('共', 872, 166, 54, 0), ('网', 866, 240, 80, 0), ('场', 868, 420, 74, 0), ('地', 776, 226, 58, 0), ('图', 772, 306, 74, 0)))
    return o + qiu('行', 866, 332, 92, 8, 2, -2) + seal(755, 366, 34)
def four():                                          # 墨：一个大字当画；其余按词拆成三短列（所有者不要一长竖行），总宽跟「墨」走；印钤在款末「图」字下，底边对齐
    o = g('行', '墨', 912, 162, 204) + ''.join(g('行', c, 982, 312 + i * 68, 58) for i, c in enumerate('尔本'))
    return o + ''.join(col(w, 920 - i * 45, 283, 32, 1.17, 600) for i, w in enumerate(('公共', '网球场', '地图'))) + seal(814, 373, 33)


def sheet():
    shot = Image.open('/tmp/twm/far_shot.png').convert('RGB'); OUT = sys.argv[1]; W = Image.new('RGB', (2040, 2190), '#E9E1CF')
    for i, (n, f) in enumerate((('一　点睛', one), ('二　主次', two), ('三　行书题款', three), ('四　泼墨', four))):
        C.compose(shot, f(), '/tmp/twm/_c.png'); im = Image.open('/tmp/twm/_c.png').crop((1200, 0, 2160, 1000)); W.paste(im, (40 + i % 2 * 1000, 80 + i // 2 * 1080))
    from PIL import ImageDraw
    d = ImageDraw.Draw(W); ft = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSerifCJK-SemiBold.ttc', 34, index=2)
    for i, n in enumerate(('方案一　点睛', '方案二　主次', '方案三　行书题款', '方案四　泼墨')): d.text((40 + i % 2 * 1000, 22 + i // 2 * 1080), n, fill='#0B3B2A', font=ft)
    W.save(OUT)


if __name__ == '__main__': sheet()
