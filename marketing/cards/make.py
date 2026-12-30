"""信息图一条命令：内容文件 → 低清总览 + 每张低清 +（--hires）2160 高清 + 自查。
  python3 marketing/cards/make.py marketing/cards/content/ao-guide-2.yaml            低清 + 自查
  python3 marketing/cards/make.py <内容> --only 3,5                                  只出几张
  python3 marketing/cards/make.py <内容> --hires                                     加 2160×2880 PNG
  python3 marketing/cards/make.py <内容> --check                                     只自查，不存图
自查有「错」时退出码 1。只看 0_总览.jpg 一张图就能过目整期（省 token）。"""
import argparse, datetime, json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
try:
    from PIL import Image, ImageDraw
except ImportError:
    sys.exit('缺 Pillow：python3 -m pip install Pillow pyyaml（Mac 见 marketing/信息图卡片流程.md「本机准备」）')
import blocks
from kit import Canvas

MIN_PX, EDGE, MAX_CHARS, STALE_DAYS = 20, 40, 260, 3
AI_WORDS = ['赋能', '打造', '极致', '一站式', '不容错过', '干货满满', '宝藏', '绝绝子', '必看', '速速', '建议收藏', '！！']


def load(path):
    txt = open(path, encoding='utf-8').read()
    if path.endswith(('.yaml', '.yml')):
        try: import yaml
        except ImportError: sys.exit('缺 pyyaml：python3 -m pip install pyyaml（或把内容写成 .json）')
        return yaml.safe_load(txt)
    return json.loads(txt)


def default_out(stem):
    for base in ('/mnt/project-files/info-cards', os.path.expanduser('~/Desktop/南伴球信息图卡片')):
        if os.path.isdir(os.path.dirname(base)): return os.path.join(base, stem)
    return os.path.join('cards_out', stem)


def check(i, p, c, y_end, ctx, last):
    """返回 [(级别, 说明)]：错 = 必须改；提醒 = 看一眼。"""
    out, n = [], f'{i:02d}'
    T = c.texts
    for x0, y0, x1, y1, sz, s in T:
        if sz < MIN_PX: out.append(('错', f'{n} 字号 {sz} < {MIN_PX}：「{s[:12]}」'))
        if x0 < EDGE - 1 or x1 > c.W - EDGE + 1 or y0 < EDGE - 1 or y1 > c.H - EDGE + 1:
            out.append(('错', f'{n} 出界或离边 < {EDGE}px：「{s[:12]}」'))
    for a in range(len(T)):
        for b in range(a + 1, len(T)):
            A, B = T[a], T[b]
            if min(A[2], B[2]) - max(A[0], B[0]) > 2 and min(A[3], B[3]) - max(A[1], B[1]) > 2:
                out.append(('错', f'{n} 字压字：「{A[5][:10]}」和「{B[5][:10]}」'))
    if y_end and y_end > (blocks.TIP_Y - 38 if p.get('tip') else blocks.RULE_Y - 20):
        out.append(('错', f'{n} 内容太长，压到小贴士 / 底线（排到 y={int(y_end)}），删字或拆页'))
    words = ''.join(t[5] for t in T)
    if p.get('type') != 'cover' and not ctx.get('src'): out.append(('错', f'{n} 没有来源行（写 source）'))
    if p.get('type') == 'cover' and ctx.get('unofficial') and '非官方' not in words: out.append(('错', f'{n} 封面没写「非官方」'))
    if last and ctx.get('unofficial') and '以官网为准' not in words: out.append(('提醒', f'{n} 末张建议写「以官网为准」'))
    cnt = len(re.findall(r'[\u4e00-\u9fff]', words)) + len(re.findall(r'[A-Za-z0-9$.%]+', words))  # 汉字 + 英文词
    if cnt > MAX_CHARS: out.append(('提醒', f'{n} 字太多（约 {cnt} 字 > {MAX_CHARS}），拆页或删'))
    for w in AI_WORDS:
        if w in words: out.append(('提醒', f'{n} 有营销腔「{w}」，改成大实话'))
    return out


def sheet(imgs, path, cols=5, tw=300):
    th = round(tw * 4 / 3); g = 16
    rows = (len(imgs) + cols - 1) // cols
    S = Image.new('RGB', (cols * (tw + g) + g, rows * (th + g + 30) + g), '#DDD6C8')
    d = ImageDraw.Draw(S)
    for k, (lab, im) in enumerate(imgs):
        x, y = g + (k % cols) * (tw + g), g + (k // cols) * (th + g + 30)
        S.paste(im.resize((tw, th)), (x, y + 30)); d.text((x, y + 8), lab, fill='#0B3B2A')
    S.save(path, quality=85)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('content'); ap.add_argument('--only', default='')
    ap.add_argument('--hires', action='store_true'); ap.add_argument('--check', action='store_true')
    ap.add_argument('--out'); ap.add_argument('--today', help='自查用的今天（YYYY-MM-DD）')
    a = ap.parse_args()
    doc = load(a.content)
    stem = os.path.splitext(os.path.basename(a.content))[0]
    out = a.out or default_out(stem)
    pages, only = doc['pages'], {int(x) for x in a.only.split(',') if x}
    checked = str(doc.get('checked', ''))
    today = datetime.date.fromisoformat(a.today) if a.today else datetime.date.today()
    issues = []
    if not checked: issues.append(('错', '内容文件没写 checked（核对日期）'))
    elif (today - datetime.date.fromisoformat(checked)).days > STALE_DAYS:
        issues.append(('提醒', f'资料 {checked} 核对，已过 {STALE_DAYS} 天：出图当天再核一遍官网，改 checked'))
    md = f'{int(checked[5:7])} 月 {int(checked[8:10])} 日核对' if checked else ''
    imgs = []
    if not a.check: os.makedirs(os.path.join(out, '低清预览'), exist_ok=True)
    for i, p in enumerate(pages, 1):
        if only and i not in only: continue
        src = p.get('source', doc.get('source'))
        ctx = dict(series=doc['series'], issue=doc.get('issue'), unofficial=doc.get('unofficial'), n=i, total=len(pages),
                   dir=os.path.dirname(os.path.abspath(a.content)), src=f'资料：{src}，{md}' if src else '')
        c, y_end = blocks.page(p, ctx, 4 if a.hires else 2)
        issues += check(i, p, c, y_end, ctx, i == len(pages))
        if a.check: continue
        name = f'{i:02d}_' + re.sub(r'[\\/:*?"<>| ]', '', p.get('title') or p.get('label') or '封面')
        low = c.export(720); low.save(os.path.join(out, '低清预览', name + '.jpg'), quality=86); imgs.append((f'{i:02d}', low))
        if a.hires:
            os.makedirs(os.path.join(out, '高清'), exist_ok=True); c.export(2160).save(os.path.join(out, '高清', name + '_2160x2880.png'))
    if imgs and not only: sheet(imgs, os.path.join(out, '低清预览', '0_总览.jpg'))
    errs = [s for lv, s in issues if lv == '错']
    for lv, s in issues: print(f'[{lv}] {s}')
    print(f'自查：{len(errs)} 错，{len(issues) - len(errs)} 提醒' + ('' if a.check else f'。图在 {out}'))
    sys.exit(1 if errs else 0)


if __name__ == '__main__':
    main()
