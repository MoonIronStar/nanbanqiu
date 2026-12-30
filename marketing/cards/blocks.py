"""版式：封面、内页框（眉标 / 页码 / 标题 / 来源 / 标志）、内容块。
内容块从上往下排，每块收 (画布, 值, y, 上下文)，返回下一块的 y。新块加一个函数并登记到 BLOCKS。"""
import importlib.util, os, random
from kit import Canvas, COLORS, mix

W, H, M = 1080, 1440, 80
CW = W - 2 * M
TOP, TIP_Y, RULE_Y = 372, 1268, 1330   # 内容起点、小贴士基线、底线


def col(v, default='INK'):
    v = v or default
    return COLORS.get(v, v)


def frame(c, ctx, kicker, title):
    k, INK, GREEN = ctx, col('INK'), col('GREEN')
    head = k['series'] + (f' · 第 {k["issue"]} 期' if k.get('issue') else '')
    c.text(M, 84, head, 'med', 24, INK, op=.72)
    c.text(W - M, 84, f'{k["n"]:02d} / {k["total"]:02d}', 'im', 24, INK, anchor='rs', op=.6)
    c.line([(M, 112), (W - M, 112)], mix(c.bg, INK, .16), 1.5)
    if kicker: c.text(M, 200, kicker, 'isb', 22, GREEN, track=.2)
    c.text(M - 4, 304, title, 'black', 92, INK)
    c.line([(M, RULE_Y), (W - M, RULE_Y)], mix(c.bg, INK, .16), 1.5)
    if k.get('src'): c.text(M, 1384, k['src'], 'reg', 22, INK, op=.6)
    c.logo(W - M - 308 / 60 * 24, 1376, 24, sym=GREEN, ink=INK)


def tip(c, s, y=TIP_Y):
    INK = col('INK'); tw = c.tw('小贴士', 'bold', 24) + 28
    c.rect(M, y - 30, tw, 42, fill=INK, r=21)
    c.text(M + tw / 2, y - 1, '小贴士', 'bold', 24, col('LIME'), anchor='ms')
    c.text(M + tw + 18, y, s, 'med', 27, INK)


def cover(p, ctx, R):
    cl = {k: col(v) for k, v in {'bg': 'INK', 'fg': 'CREAM', 'ball': 'LIME', 'seam': None, 'sym': 'LIME', **p.get('colors', {})}.items() if v}
    bg, fg = cl['bg'], cl['fg']
    c = Canvas(W, H, bg, R)
    if p.get('stars'):
        rnd = random.Random(7)
        for _ in range(46): c.circle(rnd.uniform(0, W), rnd.uniform(130, 700), rnd.choice([1.2, 1.6, 2.2]), fill=mix(bg, col('CREAM'), rnd.uniform(.35, .8)))
    if ctx.get('unofficial'):
        pw = c.tw('非官方  UNOFFICIAL', 'med', 22) + 44
        c.rect(M, 62, pw, 46, outline=fg, width=2, r=23)
        c.text(M + 22, 93, '非官方  UNOFFICIAL', 'med', 22, fg)
    right = (f'第 {ctx["issue"]} 期 · ' if ctx.get('issue') else '') + p.get('label', '')
    c.text(W - M, 93, right.strip(' ·'), 'bold', 24, fg, anchor='rs')
    for i, ln in enumerate(p.get('lines') or [ctx['series']]): c.text(M - 8, 360 + i * 180, ln, 'black', 156, fg)
    if p.get('place'): c.text(M, 620, p['place'], 'med', 32, fg, op=.75)
    lc, by, sx = mix(bg, fg, .42), 1130, 812          # 一角球场：底线 + 单打边线 + 中点，来球落线
    c.line([(0, by), (W, by)], lc, 7); c.line([(sx, 700), (sx, by)], lc, 7); c.line([(540, by), (540, by - 24)], lc, 7)
    from kit import bez3
    c.line(bez3((W + 30, 640), (1000, 700), (900, 900), (sx + 30, by - 70), 40), mix(bg, fg, .5), 3.5, dash=(12, 12))
    c.shadow(sx + 18, by + 52, 62, 14)
    c.ball(sx, by - 4, 66, rot=-24, fill=cl['ball'], seam=cl.get('seam') or bg)
    if p.get('big'): c.text(M - 4, 1010, p['big'], 'db', 104, fg)
    if p.get('sub'): c.text(M, 1064, p['sub'], 'bold', 30, fg, op=.85)
    if p.get('bottom'): c.text(M, 1252, p['bottom'], 'med', 24, fg, op=.62)
    c.logo(W - M - 308 / 60 * 26, 1372, 26, sym=cl['sym'], ink=fg)
    return c


# —————— 内容块 ——————
def b_rows(c, rows, y, ctx):
    """日程行：[日期, 星期, 中文, 英文(可空), 'hi'(高亮，可省)]"""
    INK, CREAM, LIME, P2 = col('INK'), col('CREAM'), col('LIME'), col('PAPER2')
    for r in rows:
        d, wd, zh, en, hi = (list(r) + [None, None])[:5]
        bg, fg = (INK, CREAM) if hi else (P2, INK)
        c.rect(M, y, CW, 92, fill=bg, r=16)
        c.text(M + 28, y + 60, d, 'db', 40, LIME if hi else INK)
        c.text(M + 150, y + 58, wd, 'med', 26, fg, op=.7)
        c.text(M + 240, y + (46 if en else 58), zh, 'bold', 32, fg)
        if en: c.text(M + 240, y + 76, en, 'im', 20, fg, op=.6)
        y += 104
    return y + 20


def b_tiles(c, tiles, y, ctx):
    """价格 / 数字方块：[[标签, 大字], …]，2–3 个一排，第一个高亮。"""
    n, gap = len(tiles), 28
    bw = (CW - gap * (n - 1)) / n
    for i, (lab, big) in enumerate(tiles):
        x, hi = M + i * (bw + gap), i == 0
        c.rect(x, y, bw, 300, fill=col('LIME') if hi else col('INK'), r=24)
        c.text(x + 36, y + 72, lab, 'bold', 34, col('INK') if hi else col('CREAM'))
        c.text(x + 30, y + 238, big, 'dbl', 150 if n == 2 else 110, col('INK') if hi else col('LIME'))
    return y + 360


def b_bullets(c, items, y, ctx):
    """小球打头的短句列表。"""
    for t in items:
        c.ball(M + 14, y + 26, 13, rot=-20, fill=col('GREEN'))
        c.text(M + 46, y + 38, t, 'med', 32, col('INK'))
        y += 78
    return y + 10


def b_numbered(c, items, y, ctx):
    """编号 + 小标题 + 一段说明：[[小标题, 说明], …]"""
    INK = col('INK')
    for i, (h, d) in enumerate(items, 1):
        yb = y + 38
        c.circle(M + 24, yb - 12, 24, fill=INK)
        c.text(M + 24, yb - 2, str(i), 'db', 26, col('LIME'), anchor='ms')
        c.text(M + 70, yb, h, 'bold', 36, INK)
        y = c.para(M + 70, yb + 46, d, 'reg', 28, INK, CW - 70, op=.78) + 36
        if i < len(items): c.line([(M + 70, y), (W - M, y)], mix(c.bg, INK, .12), 1.5)
        y += 14
    return y + 10


def b_items(c, items, y, ctx):
    """小标题 + 说明（不编号）：[[小标题, 说明], …]"""
    for h, d in items:
        c.text(M, y + 36, h, 'bold', 32, col('INK'))
        y = c.para(M, y + 82, d, 'reg', 28, col('INK'), CW, op=.8) + 40
    return y + 10


def b_cards(c, items, y, ctx):
    """一张张底卡：[[小标题, 说明], …]，第一张高亮。"""
    for i, (h, d) in enumerate(items):
        c.rect(M, y, CW, 190, fill=col('LIME') if i == 0 else col('PAPER2'), r=22)
        c.text(M + 36, y + 56, h, 'bold', 38, col('INK'))
        c.para(M + 36, y + 110, d, 'reg', 28, col('INK'), CW - 72, op=.8)
        y += 214
    return y


def b_big(c, v, y, ctx):
    """一个大数字 / 日期，下面一行小字：{text, sub}"""
    v = v if isinstance(v, dict) else {'text': v}
    c.text(M - 6, y + 190, v['text'], 'dbl', 230, col('INK'))
    if v.get('sub'): c.text(M, y + 260, v['sub'], 'bold', 34, col('INK'), op=.8)
    return y + (300 if v.get('sub') else 230)


def b_names(c, names, y, ctx):
    """两列小球名单。"""
    for i, nm in enumerate(names):
        x, yy = M + (i % 2) * 460, y + 40 + (i // 2) * 70
        c.ball(x + 14, yy - 12, 13, rot=-20)
        c.text(x + 44, yy, nm, 'db', 38, col('INK'))
    return y + 40 + ((len(names) + 1) // 2) * 70


def b_label(c, s, y, ctx):
    c.text(M, y + 30, s, 'bold', 30, col('GREEN')); return y + 56


def b_note(c, s, y, ctx):
    return c.para(M, y + 30, s, 'med', 27, col('INK'), CW, op=.75) + 30


def b_gap(c, n, y, ctx): return y + int(n)


def b_custom(c, ref, y, ctx):
    """特殊页：'文件.py:函数'（文件放内容文件旁边），函数 (画布, 上下文, y) → y。"""
    f, fn = ref.split(':')
    spec = importlib.util.spec_from_file_location('custom', os.path.join(ctx['dir'], f))
    mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod)
    return getattr(mod, fn)(c, ctx, y)


BLOCKS = {k[2:]: v for k, v in globals().items() if k.startswith('b_')}


def page(p, ctx, R):
    if p.get('type') == 'cover': return cover(p, ctx, R), None
    c = Canvas(W, H, col(p.get('bg'), 'PAPER'), R)
    frame(c, ctx, p.get('kicker'), p['title'])
    y = TOP
    for blk in p.get('blocks', []):
        (name, val), = blk.items()
        if name not in BLOCKS: raise SystemExit(f'第 {ctx["n"]} 张：没有「{name}」这种块（有：{"、".join(BLOCKS)}）')
        y = BLOCKS[name](c, val, y, ctx)
    if p.get('tip'): tip(c, p['tip'])
    return c, y
