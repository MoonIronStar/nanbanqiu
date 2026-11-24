"""慢球（230 起）：木心气质文案 × 单一静物。骨架：左上编号，左上大字 2–3 行（宋体），一个主角，右下落款。
文案见 文案_木心气质.md；图上不署木心名。"""
from lib import SERIF, SANS


def copy(p, no, lines, ink='#F7EBD6', sub_c=None, mark_c=None, y=210, size=68, lh=104, total=None):
    sub_c = sub_c or ink
    mark_c = mark_c or ink
    p.append(f'<text x="72" y="86" font-family="{SANS}" font-weight="500" font-size="18" letter-spacing="6" fill="{sub_c}" opacity=".75">南伴球 · 慢球　{no:02d}' + (f' / {total:02d}' if total else '') + '</text>')
    for i, t in enumerate(lines):
        p.append(f'<text x="72" y="{y + i * lh}" font-family="{SERIF}" font-weight="700" font-size="{size}" letter-spacing="4" fill="{ink}">{t}</text>')
    p.append(f'<g transform="translate(1008 1290)"><circle cx="-134" cy="-8" r="8" fill="#C6EA3D"/><circle cx="-120" cy="1" r="5" fill="#C6EA3D"/>'
             f'<text x="0" y="5" text-anchor="end" font-family="{SANS}" font-weight="700" font-size="24" letter-spacing="6" fill="{mark_c}">南伴球</text></g>')
