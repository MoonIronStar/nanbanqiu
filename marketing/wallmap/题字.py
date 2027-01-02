"""把书法字体里的字取成 SVG 路径（字体来自 npm 的 @fontsource，OFL 开源授权，可商用）。
用过的字已存在 素材/题字轮廓.json，不用备字体；要写新字才备：
  mkdir -p /tmp/twm/fonts/ma-shan-zheng && cd $_ && npm pack @fontsource/ma-shan-zheng && tar xzf *.tgz
放别处就设环境变量 NBQ_FONTS。宋体（方案二）用系统 Noto Serif CJK（apt fonts-noto-cjk fonts-noto-cjk-extra）。"""
import glob, json, os
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.ttLib import TTFont, TTCollection
DIR = os.environ.get('NBQ_FONTS', '/tmp/twm/fonts')
F = dict(楷='ma-shan-zheng', 行='zhi-mang-xing', 草='liu-jian-mao-cao', 逸='long-cang'); _c = {}
SAVED = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '素材', '题字轮廓.json')))


def fonts(k):
    if k not in _c:
        if k in F: _c[k] = [TTFont(f) for f in glob.glob(f'{DIR}/{F[k]}/package/files/*.woff2')]
        else: _c[k] = [next(f for f in TTCollection(f'/usr/share/fonts/opentype/noto/NotoSerifCJK-{k}.ttc').fonts if 'SC' in f['name'].getDebugName(1))]
        assert _c[k], f'没有字体 {k}，先看文件头怎么备'
    return _c[k]


def contours(k, ch):
    """一个字的各条轮廓：[(路径, 外框)]，字面归一到 1000。"""
    if ch in SAVED.get(k, {}): return SAVED[k][ch]          # 海报标题用过的字已存在仓库里，不用再下字体
    f = next(f for f in fonts(k) if ord(ch) in f.getBestCmap()); gs = f.getGlyphSet(); r = DecomposingRecordingPen(gs); gs[f.getBestCmap()[ord(ch)]].draw(r); s = 1000 / f['head'].unitsPerEm; out, cur = [], []
    for op in r.value:
        cur.append(op)
        if op[0] in ('closePath', 'endPath'):
            p, b = SVGPathPen(gs), BoundsPen(gs)
            for q in (p, b): [getattr(q, o)(*a) for o, a in cur]
            out.append((p.getCommands(), [v * s for v in b.bounds], s)); cur = []
    return out


def glyph(k, ch, cx, cy, size, fill, drop=None, rot=0):
    """按字的墨迹外框居中放在 (cx, cy)，size = 外框长边的像素。drop：去掉第几条轮廓。返回 (svg, 坐标换算)。"""
    C = contours(k, ch); x0, y0 = min(b[0] for _, b, _ in C), min(b[1] for _, b, _ in C); x1, y1 = max(b[2] for _, b, _ in C), max(b[3] for _, b, _ in C); s = size / max(x1 - x0, y1 - y0); mx, my = (x0 + x1) / 2, (y0 + y1) / 2
    d = ' '.join(p for i, (p, _, _) in enumerate(C) if i != drop); u = C[0][2]
    return f'<g transform="rotate({rot} {cx} {cy}) translate({cx} {cy}) scale({s} {-s}) translate({-mx} {-my}) scale({u})"><path d="{d}" fill="{fill}"/></g>', lambda x, y: (cx + (x - mx) * s, cy - (y - my) * s, s)
