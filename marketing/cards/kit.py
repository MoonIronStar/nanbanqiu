"""信息图画布（PIL，不用浏览器）。设计单位 1080 宽，内部放大 R 倍画再缩小抗锯齿。
每次写字都记下框和字号，make.py 用它自动查：出界、压字、字太小。"""
import json, math, os, re, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops

HERE = os.path.dirname(os.path.abspath(__file__))
COLORS = {'PAPER': '#F4ECDD', 'PAPER2': '#EAE0CC', 'INK': '#0B3B2A', 'GREEN': '#176B4D',
          'LIME': '#C6EA3D', 'ORANGE': '#E2683C', 'CREAM': '#F7EBD6'}
# 字体：思源黑体 SC（中文）+ Inter（数字、英文）。按名字在常见目录里找，Mac / Linux 通用。
FONT_FILES = {
    'black': ['NotoSansSC-Black.otf', 'NotoSansCJKsc-Black.otf', ('NotoSansCJK-Black.ttc', 2)],
    'bold': ['NotoSansSC-Bold.otf', 'NotoSansCJKsc-Bold.otf', ('NotoSansCJK-Bold.ttc', 2)],
    'med': ['NotoSansSC-Medium.otf', 'NotoSansCJKsc-Medium.otf', ('NotoSansCJK-Medium.ttc', 2)],
    'reg': ['NotoSansSC-Regular.otf', 'NotoSansCJKsc-Regular.otf', ('NotoSansCJK-Regular.ttc', 2)],
    'db': ['InterDisplay-Bold.otf', 'Inter-Bold.otf', 'Inter-Bold.ttf'],
    'dbl': ['InterDisplay-Black.otf', 'Inter-Black.otf', 'Inter-Black.ttf', 'InterDisplay-Bold.otf'],
    'isb': ['Inter-SemiBold.otf', 'Inter-SemiBold.ttf'],
    'im': ['Inter-Medium.otf', 'Inter-Medium.ttf'],
}
FONT_DIRS = ['~/.fonts', '~/.local/share/fonts', '~/Library/Fonts', '/Library/Fonts', '/usr/share/fonts', '/tmp/fonts']
GET_FONTS = 'bash marketing/cards/get_fonts.sh'
_found, _fc = {}, {}


def _index():
    if _found: return _found
    for d in FONT_DIRS:
        for root, _, fs in os.walk(os.path.expanduser(d)):
            for f in fs: _found.setdefault(f, os.path.join(root, f))
    return _found


def font_path(k):
    idx = _index()
    for c in FONT_FILES[k]:
        name, i = c if isinstance(c, tuple) else (c, 0)
        if name in idx: return idx[name], i
    sys.exit(f'缺字体「{k}」（{FONT_FILES[k][0]}）。装字体：{GET_FONTS}')


def hexrgb(h): h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def mix(a, b, t):
    A, B = hexrgb(a), hexrgb(b)
    return '#%02X%02X%02X' % tuple(round(A[i] * (1 - t) + B[i] * t) for i in range(3))


def bez3(p0, p1, p2, p3, n=24):
    return [tuple((1 - t) ** 3 * p0[j] + 3 * (1 - t) ** 2 * t * p1[j] + 3 * (1 - t) * t * t * p2[j] + t ** 3 * p3[j] for j in (0, 1))
            for t in (i / n for i in range(n + 1))]


def _subpaths(d):
    """glyphs.json 的路径（绝对 M L H V Q C Z）→ 点列表。"""
    toks, subs, cur, pos, i = re.findall(r'[MLHVQCZ]|-?\d*\.?\d+', d), [], [], (0, 0), 0
    cmd = None
    while i < len(toks):
        if toks[i] in 'MLHVQCZ': cmd = toks[i]; i += 1
        if cmd == 'Z':
            subs.append(cur); cur = []; continue
        n = {'M': 2, 'L': 2, 'H': 1, 'V': 1, 'Q': 4, 'C': 6}[cmd]
        v = [float(x) for x in toks[i:i + n]]; i += n
        if cmd == 'M':
            if cur: subs.append(cur)
            pos = (v[0], v[1]); cur = [pos]; cmd = 'L'; continue
        if cmd in 'LHV':
            pos = (v[0], v[1]) if cmd == 'L' else (v[0], pos[1]) if cmd == 'H' else (pos[0], v[0]); cur.append(pos)
        elif cmd == 'Q':
            c, e = (v[0], v[1]), (v[2], v[3])
            cur += [tuple((1 - t) ** 2 * pos[j] + 2 * (1 - t) * t * c[j] + t * t * e[j] for j in (0, 1)) for t in (k / 12 for k in range(1, 13))]; pos = e
        else:
            e = (v[4], v[5]); cur += bez3(pos, (v[0], v[1]), (v[2], v[3]), e)[1:]; pos = e
    if cur: subs.append(cur)
    return [s for s in subs if s]


class Canvas:
    def __init__(self, w, h, bg, R=2):
        self.W, self.H, self.R, self.bg = w, h, R, bg
        self.im = Image.new('RGB', (w * R, h * R), bg)
        self.d = ImageDraw.Draw(self.im, 'RGBA')
        self.texts = []                    # (x0, y0, x1, y1, 字号, 文字)

    def font(self, k, size):
        key = (k, size, self.R)
        if key not in _fc:
            p, i = font_path(k); _fc[key] = ImageFont.truetype(p, int(round(size * self.R)), index=i)
        return _fc[key]

    def rect(self, x, y, w, h, fill=None, r=0, outline=None, width=0):
        R = self.R; box = [x * R, y * R, (x + w) * R, (y + h) * R]
        self.d.rounded_rectangle(box, r * R, fill=fill, outline=outline, width=int(width * R))

    def circle(self, cx, cy, r, fill=None):
        R = self.R; self.d.ellipse([(cx - r) * R, (cy - r) * R, (cx + r) * R, (cy + r) * R], fill=fill)

    def line(self, pts, fill, width=2, dash=None):
        R = self.R; pts = [(x * R, y * R) for x, y in pts]
        if not dash:
            self.d.line(pts, fill=fill, width=int(width * R), joint='curve'); return
        on, off, draw, left = dash[0] * R, dash[1] * R, True, dash[0] * R
        for a, b in zip(pts, pts[1:]):
            L, s = math.dist(a, b), 0
            while s < L:
                e = min(L, s + left)
                if draw:
                    self.d.line([(a[0] + (b[0] - a[0]) * s / L, a[1] + (b[1] - a[1]) * s / L),
                                 (a[0] + (b[0] - a[0]) * e / L, a[1] + (b[1] - a[1]) * e / L)], fill=fill, width=int(width * R))
                left -= e - s; s = e
                if left <= 1e-6: draw = not draw; left = on if draw else off

    def tw(self, s, k, size, track=0):
        return (self.font(k, size).getlength(s) + track * size * self.R * max(len(s) - 1, 0)) / self.R

    def text(self, x, y, s, k, size, fill, anchor='ls', track=0, op=1.0):
        """anchor：l/m/r + s(基线)；track = 字距（em）。返回宽度。"""
        s = str(s); f, R = self.font(k, size), self.R
        if op < 1: fill = mix(self.bg, fill, op)
        w = self.tw(s, k, size, track)
        x0 = x - (w / 2 if anchor[0] == 'm' else w if anchor[0] == 'r' else 0)
        cx = x0 * R
        for part in ([s] if not track else list(s)):
            self.d.text((cx, y * R), part, font=f, fill=fill, anchor='ls')
            cx += f.getlength(part) + track * size * R
        asc, desc = f.getmetrics()
        self.texts.append((x0, y - asc / R * .82, x0 + w, y + desc / R * .5, size, s))
        return w

    def para(self, x, y, s, k, size, fill, maxw, lh=1.45, op=1.0):
        """按字断行（标点不落行首）。返回最后一行基线。"""
        lines, cur = [], ''
        for tk in re.findall(r'[A-Za-z0-9$][A-Za-z0-9.\-/:\'$%]*|\n|.', str(s)):
            if tk == '\n': lines.append(cur); cur = ''; continue
            if cur and self.tw(cur + tk, k, size) > maxw:
                if tk in '，。、；：）」』！？,.': lines.append(cur + tk); cur = ''; continue
                lines.append(cur.rstrip()); cur = tk.lstrip()
            else: cur += tk
        if cur: lines.append(cur)
        for i, ln in enumerate(lines): self.text(x, y + i * size * lh, ln, k, size, fill, op=op)
        return y + (len(lines) - 1) * size * lh

    def ball(self, cx, cy, r, rot=-22, fill='#C6EA3D', seam=None, seam_w=None):
        """平涂网球，球缝镂空成底色。"""
        seam = seam or self.bg; self.circle(cx, cy, r, fill=fill)
        th = math.radians(rot)
        tr = lambda p: (cx + p[0] * math.cos(th) - p[1] * math.sin(th), cy + p[0] * math.sin(th) + p[1] * math.cos(th))
        for sg in (-1, 1):
            pts = bez3((sg * r * .669, -r * .743), (sg * r * .3, -r * .34), (sg * r * .3, r * .34), (sg * r * .669, r * .743), 40)
            self.line([tr(p) for p in pts], seam, width=seam_w or .14 * r)

    def shadow(self, cx, cy, rx, ry, op=.3, blur=9, color='#140a00'):
        R = self.R; lay = Image.new('L', self.im.size, 0)
        ImageDraw.Draw(lay).ellipse([(cx - rx) * R, (cy - ry) * R, (cx + rx) * R, (cy + ry) * R], fill=int(255 * op))
        self.im.paste(Image.new('RGB', self.im.size, color), (0, 0), lay.filter(ImageFilter.GaussianBlur(blur * R)))
        self.d = ImageDraw.Draw(self.im, 'RGBA')

    def logo(self, x, y_mid, h, sym='#C6EA3D', ink='#FFFFFF'):
        """南伴球横式标志（规范 v1.0，字形来自 marketing/brand/glyphs.json）。x 左端，y_mid 字中线，h 字高。返回宽度。"""
        R, hole = self.R, self.bg
        hh = 1.25 * h; s = hh / 68.5; ox, oy = x - 14 * s, y_mid - hh / 2 - 14 * s
        self.ball(ox + 40 * s, oy + 40 * s, 26 * s, rot=-22, fill=sym, seam=hole)
        self.circle(ox + 67 * s, oy + 66 * s, 19.7 * s, fill=hole)
        self.ball(ox + 67 * s, oy + 66 * s, 16.5 * s, rot=28, fill=sym, seam=hole)
        f = 100.0 * h / 94; top = y_mid - h / 2; base = top + 84.9 * h / 94
        x0 = x + 69.5 * s + .75 * 33 * hh / 68.5
        bx, by, bw, bh = int((x0 - 20) * R), int((top - 20) * R), int((3.6 * f + 40) * R), int((h + 40) * R)
        mask = Image.new('1', (bw, bh), 0)
        glyphs = json.load(open(os.path.join(HERE, '..', 'brand', 'glyphs.json')))['cjk']
        for i, ch in enumerate('南伴球'):
            gx = x0 - 5.6 * h / 94 + i * f * 1.16
            for sp in _subpaths(glyphs[ch]):
                m = Image.new('1', (bw, bh), 0)
                ImageDraw.Draw(m).polygon([((gx + px * f / 1000) * R - bx, (base - py * f / 1000) * R - by) for px, py in sp], fill=1)
                mask = ImageChops.logical_xor(mask, m)
        self.im.paste(Image.new('RGB', (bw, bh), ink), (bx, by), mask.convert('L'))
        self.d = ImageDraw.Draw(self.im, 'RGBA')
        return x0 - x + 3 * f + .32 * f - 11.2 * h / 94

    def export(self, width):
        return self.im.resize((width, round(width * self.H / self.W)), Image.LANCZOS)
