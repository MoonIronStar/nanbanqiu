from lib import *
import footer
import qrcode
from qrcode import constants as QC

META = dict(
    id=264, slug='scan-card', title='扫码加入球局', lines=['扫码加入球局'],
    style=['二维码', '极简', '排版'], tone='深色', demo=True,
    concept='一格一天，正好 365 格。没打的天是深浅不一的月白小方块，光从左上斜洒下来；打了球的 52 天是黄绿小网球（约每周一次）；无底牌、无光晕。',
    use='小红书第二张图，引导扫码进 www.nanbanqiu.app',
)

DIM, BRIGHT, LIME, SEAM = (150, 196, 170), (250, 254, 246), '#C2E557', '#1B6B4E'


def tone(t):
    """t∈[0,1]：0 = 最深的一粒（仍是淡月白，对比足够扫码），1 = 最亮。"""
    return '#%02X%02X%02X' % tuple(round(a + (b - a) * t) for a, b in zip(DIM, BRIGHT))


URL = 'https://www.nanbanqiu.app/'
FLIPS = [(27, 28), (4, 20), (27, 19), (7, 12), (18, 28)]   # 补 5 格凑满 365（都在纠错能力内，已实扫验证）
N_BALL = 52                                                  # 约每周一次


def matrix():
    q = qrcode.QRCode(version=3, error_correction=QC.ERROR_CORRECT_M, border=0, mask_pattern=2)
    q.add_data(URL); q.make(fit=False)
    M = [r[:] for r in q.get_matrix()]
    for r, k in FLIPS:
        M[r][k] = True
    return M


def days(x, y, size):
    """一格一天：定位点之外正好 365 个亮格 = 一年的每一天。没打的天 = 白方块，打了球的天（52 天）= 黄绿小网球。
    不加任何底色 / 光晕，边缘全部锐利（反色码，对比最大化）。球的分布是装饰，不代表真实数据。"""
    M = matrix(); n = len(M); c = size / n; out = []
    fin = lambda r, k: (r < 7 and k < 7) or (r < 7 and k >= n - 7) or (r >= n - 7 and k < 7)
    cells = [(r, k) for r in range(n) for k in range(n) if M[r][k] and not fin(r, k)]
    assert len(cells) == 365, len(cells)
    balls = set()
    while len(balls) < N_BALL:                     # 打球的日子会连着：一段 1–3 天
        i = random.randrange(365)
        for j in range(i, min(365, i + random.choice([1, 1, 2, 2, 3]))):
            if len(balls) < N_BALL:
                balls.add(j)
    for i, (r, k) in enumerate(cells):
        cx, cy = x + (k + .5) * c, y + (r + .5) * c
        # 光从左上方斜洒下来：越靠近光源越亮，再叠一点逐格的深浅（有的天亮，有的天淡）
        field = 1 - .62 * math.hypot((cx - x) / size - .22, (cy - y) / size - .12)
        t = max(0, min(1, field + random.uniform(-.34, .2)))
        if i in balls:
            out.append(f'<use href="#b264" opacity="{.78 + .22 * t:.2f}" transform="translate({cx:.2f} {cy:.2f}) scale({c * .47 / 100:.4f})"/>')
        else:
            out.append(f'<rect x="{x + k * c + c * .08:.2f}" y="{y + r * c + c * .08:.2f}" width="{c * .84:.2f}" height="{c * .84:.2f}" rx="{c * .3:.2f}" fill="{tone(t)}"/>')
    for (r0, k0) in [(0, 0), (0, n - 7), (n - 7, 0)]:
        fx, fy = x + k0 * c, y + r0 * c
        out.append(f'<rect x="{fx + .5 * c:.2f}" y="{fy + .5 * c:.2f}" width="{6 * c:.2f}" height="{6 * c:.2f}" rx="{1.2 * c:.2f}" fill="none" stroke="#EEF7EA" stroke-width="{c:.2f}"/>'
                   f'<rect x="{fx + 2 * c:.2f}" y="{fy + 2 * c:.2f}" width="{3 * c:.2f}" height="{3 * c:.2f}" rx="{.9 * c:.2f}" fill="#EEF7EA"/>')
    return ''.join(out)


BALL = (f'<g id="b264"><circle r="100" fill="{LIME}"/><g fill="none" stroke="{SEAM}" stroke-width="13" stroke-linecap="round" transform="rotate(-28)">'
        '<path d="M-52 -62 C-24 -30 -24 30 -52 62"/><path d="M52 -62 C24 -30 24 30 52 62"/></g></g>')


def svg():
    random.seed(264)
    Q = 640; qx, qy = 540 - Q / 2, 200
    cream = '#F7EBD6'
    ticks = ''.join(
        f'<path d="M{x} {y + dy * 26} L{x} {y} L{x + dx * 26} {y}" fill="none" stroke="{cream}" stroke-opacity=".34" stroke-width="2"/>'
        for x, y, dx, dy in [(64, 64, 1, 1), (W - 64, 64, -1, 1), (64, H - 64, 1, -1), (W - 64, H - 64, -1, -1)])
    # 标题宽度 = 码宽：6 个字等距，首字左缘对齐左定位点，末字右缘对齐右定位点
    fs, ch = 82, '扫码加入球局'
    gap = (Q - len(ch) * fs) / (len(ch) - 1)
    ty = qy + Q + 130
    heading = ''.join(f'<text x="{qx + i * (fs + gap) + fs / 2:.1f}" y="{ty}" text-anchor="middle" font-family="{SERIF}" font-weight="700" font-size="{fs}" fill="#EEF6E8" fill-opacity=".94">{c}</text>' for i, c in enumerate(ch))
    body = f'''
<defs>{BALL}
<radialGradient id="bg264" cx="30%" cy="22%" r="95%"><stop offset="0" stop-color="#17614A"/><stop offset=".5" stop-color="#0C3A2B"/><stop offset="1" stop-color="#05190F"/></radialGradient>
</defs>
<rect width="{W}" height="{H}" fill="url(#bg264)"/>
{ticks}
{days(qx, qy, Q)}
{heading}
<text x="540" y="{ty + 80}" text-anchor="middle" font-family="{SANS}" font-weight="500" font-size="19" letter-spacing="7" fill="#fff" opacity=".5">WWW.NANBANQIU.APP</text>
{footer.mark(1262, '#fff')}
{grain(.10)}'''
    return page(body)
