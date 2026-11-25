"""瞬间（222 起）：借发布会邀请函的思路（一个主角做到极致、预告式短句、大留白、情绪先于信息），不借它的元素。
每张只画网球生活里一个心理瞬间；统一骨架：左上编号、主角、左下宋体短句 + 一句心里话 + 一行邀请、右下落款。"""
from lib import SERIF, SANS


def frame(p, no, title, sub, info, ink='#1E2A22', sub_c='#4A5A50', info_c='#6A7A70', mark_c=None, total=4):
    mark_c = mark_c or ink
    p.append(f'<text x="72" y="86" font-family="{SANS}" font-weight="500" font-size="18" letter-spacing="6" fill="{info_c}">南伴球 · 瞬间　{no:02d}' + (f' / {total:02d}' if total else '') + '</text>')
    p.append(f'<text x="68" y="1178" font-family="{SERIF}" font-weight="900" font-size="92" fill="{ink}">{title}</text>')
    p.append(f'<text x="74" y="1236" font-family="{SANS}" font-weight="500" font-size="30" fill="{sub_c}">{sub}</text>')
    p.append(f'<text x="74" y="1290" font-family="{SANS}" font-weight="500" font-size="20" letter-spacing="3" fill="{info_c}">{info}</text>')
    p.append(f'<g transform="translate(1008 1290)"><circle cx="-134" cy="-8" r="8" fill="#C6EA3D"/><circle cx="-120" cy="1" r="5" fill="#C6EA3D"/>'
             f'<text x="0" y="5" text-anchor="end" font-family="{SANS}" font-weight="700" font-size="24" letter-spacing="6" fill="{mark_c}">南伴球</text></g>')


def racket(x, y, ang, frame='#F4F1E8', grip='#1E2A22', s=1.0, sid='r'):
    """转发到 assets.props.racket_pro（B2b，#629）；旧调用不变。"""
    from assets.props import racket_pro
    return racket_pro(x, y, ang, s=s, sid=sid, frame=frame, grip=grip).svg
