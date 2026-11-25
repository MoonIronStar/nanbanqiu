"""场景小件（Issue #629 B2）：灯、球网、云、树。从慢球 232 / 235 抽出，参数化；画法与原图逐像素一致（灯、网）。
同一张图里同类小件的 id（`lid`）不能重复。"""
from . import layer, A


@layer
def lamp(x, ground, h=500, cone=True, lid='l', cone_l=-500, cone_r=180, cone_to=330, pool=(-170, 270, 330)):
    """球场灯杆（235）。x 杆中心，ground 地面 y，h 杆高；cone=True 画灯锥光 + 地面光斑：锥底在 ground+cone_to，左右偏移 cone_l / cone_r，
    光斑 pool=(dx, dy, rx)。锚点 light=灯头位置。"""
    top = ground - h
    c = ''
    if cone:
        c = (f'<defs><linearGradient id="lc{lid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE7B0" stop-opacity=".6"/><stop offset="1" stop-color="#FFE7B0" stop-opacity=".12"/></linearGradient></defs>'
             f'<path d="M{x} {top + 20} L{x + cone_l} {ground + cone_to} L{x + cone_r} {ground + cone_to}Z" fill="url(#lc{lid})"/>'
             f'<ellipse cx="{x + pool[0]}" cy="{ground + pool[1]}" rx="{pool[2]}" ry="54" fill="#FFE7B0" opacity=".28" filter="url(#bl28)"/>')
    pole = (f'<rect x="{x - 8}" y="{top}" width="16" height="{h}" fill="#EADFC6"/>'
            f'<rect x="{x - 56}" y="{top - 24}" width="112" height="34" rx="8" fill="#F4EED8"/><circle cx="{x}" cy="{top - 4}" r="90" fill="#FFE7B0" opacity=".35" filter="url(#bl28)"/>'
            f'<rect x="{x - 40}" y="{top - 10}" width="80" height="14" rx="6" fill="#FFF3C8"/>')
    return A(c + pole, ground=ground, light=(x, top - 4))


@layer
def net(x0, x1, top, bottom, step=20, glow=True, col='#F4EED8'):
    """球网（232）：网格 + 白色网带 + 两根网柱；glow 在网后铺一层暖光。top 为网格上沿，bottom 为网柱 / 地面接触点。"""
    v = ''.join(f'<path d="M{x0 + i * step} {top} V{top + 220}" stroke="{col}" stroke-width="1.6" opacity=".5"/>' for i in range((x1 - x0) // step + 1))
    hz = ''.join(f'<path d="M{x0} {top + j * step} H{x1}" stroke="{col}" stroke-width="1.6" opacity=".5"/>' for j in range(12))
    g = f'<rect x="{x0}" y="{top - 8}" width="{x1 - x0}" height="228" fill="#F7C27A" opacity=".16"/>' if glow else ''
    return A(g + v + hz + f'<rect x="{x0}" y="{top - 12}" width="{x1 - x0}" height="12" rx="6" fill="{col}"/>'
             f'<rect x="{x0 - 12}" y="{top - 24}" width="24" height="{bottom - top + 24}" rx="8" fill="#EADFC6"/>'
             f'<rect x="{x1 - 12}" y="{top - 24}" width="24" height="{bottom - top + 24}" rx="8" fill="#EADFC6"/>', ground=bottom)


@layer
def cloud(x, y, s=1.0, col='#FFFFFF', op=.85):
    """扁平云：三个圆叠一条底；(x, y) 为云底中心，s 缩放（s=1 约 260 宽）。"""
    return A(f'<g transform="translate({x} {y}) scale({s})" fill="{col}" opacity="{op}"><circle cx="-60" cy="-26" r="44"/><circle cx="0" cy="-48" r="58"/>'
             f'<circle cx="68" cy="-24" r="42"/><rect x="-110" y="-30" width="220" height="32" rx="16"/></g>')


@layer
def tree(x, ground, s=1.0, kind='round', col='#1F7A56', trunk='#5B4632'):
    """树：kind=round 圆冠（球场边的树）/ pine 松形；(x, ground) 为树根，s=1 约 300 高。"""
    crown = (f'<circle cx="0" cy="-210" r="90" fill="{col}"/><circle cx="-56" cy="-170" r="62" fill="{col}"/><circle cx="58" cy="-174" r="60" fill="{col}"/>'
             if kind == 'round' else
             f'<path d="M0 -300 L-70 -160 H-36 L-96 -60 H96 L36 -160 H70Z" fill="{col}"/>')
    return A(f'<g transform="translate({x} {ground}) scale({s})"><rect x="-10" y="-110" width="20" height="110" rx="6" fill="{trunk}"/>{crown}</g>', ground=ground)


@layer
def sky_ground(gid, sky=(('0', '#FFF3D6'), ('1', '#F7DDB0')), ground=('#176B4D', '#0E5139'), horizon=960, part='both'):
    """天空渐变 + 地面渐变（234 / 237）。gid 区分渐变 id；sky=((offset, 色), ...)；part='sky' 只画天、'ground' 只画地，
    方便把球、落叶等夹在天和地之间保持叠放顺序。锚点 ground=horizon。"""
    from lib import W, H
    s = (f'<defs><linearGradient id="s{gid}" x1="0" y1="0" x2="0" y2="1">' + ''.join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in sky) + '</linearGradient></defs>'
         f'<rect width="{W}" height="{H}" fill="url(#s{gid})"/>')
    g = (f'<defs><linearGradient id="g{gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{ground[0]}"/><stop offset="1" stop-color="{ground[1]}"/></linearGradient></defs>'
         f'<rect x="0" y="{horizon}" width="{W}" height="{H - horizon}" fill="url(#g{gid})"/>')
    return A({'sky': s, 'ground': g, 'both': s + g}[part], ground=horizon)


@layer
def leaf(x, y, r, col, s=1.0):
    """秋叶一片（234）：(x, y) 叶心，r 旋转角，s 缩放。"""
    return A(f'<g transform="translate({x} {y}) rotate({r}) scale({s})"><path d="M0 -26 Q18 -8 0 28 Q-18 -8 0 -26Z" fill="{col}"/>'
             f'<path d="M0 -22 V30" stroke="#7A3E18" stroke-width="1.6" opacity=".5"/></g>')


@layer
def wind_lines(starts, q=(260, -50), e=(560, 10), col='#176B4D', op=.3, w=2.4):
    """风线（234 / 237）：从 starts 里每个起点画一条二次曲线，控制点 / 终点相对起点偏移 q / e。"""
    return A(''.join(f'<path d="M{x} {y} Q{x + q[0]} {y + q[1]} {x + e[0]} {y + e[1]}" stroke="{col}" stroke-width="{w}" fill="none" opacity="{op}" stroke-linecap="round"/>' for x, y in starts))


@layer
def dotted_arc(d, col='#176B4D', w=3, op=.6):
    """球的虚线轨迹（路径 d 自带），237 / 236；与 props.trail 的区别：颜色、粗细、透明度可调。"""
    return A(f'<path d="{d}" stroke="{col}" stroke-width="{w}" stroke-dasharray="3 16" stroke-linecap="round" fill="none" opacity="{op}"/>')


@layer
def dots(items, col='#F7EBD6'):
    """散开的小圆点（236）：items = [(x, y, r, 透明度), ...]。"""
    return A(''.join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{col}" opacity="{o}"/>' for x, y, r, o in items))


@layer
def bench(x, y, w=380):
    """长凳（165 / 169）：(x, y) 为座面左上角，w 宽；座面 26 高 + 凳身 70 高。"""
    return A(f'<rect x="{x}" y="{y}" width="{w}" height="26" rx="4" fill="#B8784A"/><rect x="{x}" y="{y + 26}" width="{w}" height="70" fill="#A0663E"/>'
             f'<rect x="{x}" y="{y + 26}" width="{w}" height="6" fill="#8A5634"/>', ground=y + 96)


@layer
def scoreboard(x, y, a='40', b='40', style='green'):
    """围网上的记分牌，(x, y) 左上角：style='green'（228 / 229，150×76）或 'dark'（227，200×110，两格中间有横线）。"""
    from lib import SANS
    if style == 'green':
        box = (f'<rect x="{x}" y="{y}" width="150" height="76" rx="6" fill="#176B4D"/><rect x="{x + 12}" y="{y + 10}" width="58" height="56" rx="4" fill="#FFFFFF"/>'
               f'<rect x="{x + 80}" y="{y + 10}" width="58" height="56" rx="4" fill="#FFFFFF"/>')
        t = [(x + 41, y + 52, 38, '#176B4D', a), (x + 109, y + 52, 38, '#176B4D', b)]
    else:
        box = (f'<rect x="{x}" y="{y}" width="200" height="110" rx="8" fill="#1A2E2C"/><rect x="{x + 16}" y="{y + 14}" width="78" height="82" rx="6" fill="#E8E4D6"/>'
               f'<rect x="{x + 106}" y="{y + 14}" width="78" height="82" rx="6" fill="#E8E4D6"/><path d="M{x + 16} {y + 55} H{x + 94} M{x + 106} {y + 55} H{x + 184}" stroke="#1A2E2C" stroke-width="2"/>')
        t = [(x + 55, y + 79, 54, '#1A2E2C', a), (x + 145, y + 79, 54, '#1A2E2C', b)]
    return A(box + ''.join(f'<text x="{tx}" y="{ty}" text-anchor="middle" font-family="{SANS}" font-weight="900" font-size="{fs}" fill="{c}">{s}</text>' for tx, ty, fs, c, s in t))
